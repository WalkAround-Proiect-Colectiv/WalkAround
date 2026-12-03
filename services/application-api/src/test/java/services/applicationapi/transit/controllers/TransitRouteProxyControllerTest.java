package services.applicationapi.transit.controllers;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.SocketTimeoutException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.ResponseCreator;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import services.applicationapi.configuration.SecurityConfiguration;

class TransitRouteProxyControllerTest {

    private static final String BODY = """
            {"start":{"lat":46.77,"lng":23.58},"end":{"lat":46.78,"lng":23.59},"modes":["TRAM"]}""";

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import(SecurityConfiguration.class)
    static class TestConfiguration {
        @Bean("applicationJwtDecoder") JwtDecoder decoder() {
            return token -> Jwt.withTokenValue(token).header("alg", "none").subject("user").build();
        }
        @Bean TransitRouteProxyController controller() { return new TransitRouteProxyController("http://routing.test"); }
    }

    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;
    private MockRestServiceServer routing;

    @BeforeEach
    void setup() {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(TestConfiguration.class);
        context.refresh();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        routing = MockRestServiceServer.createServer(
                context.getBean(TransitRouteProxyController.class).restTemplate());
    }

    @AfterEach
    void close() { context.close(); }

    private ResultActions searchSignedIn() throws Exception {
        return mvc.perform(post("/api/v1/transit/routes").header("Authorization", "Bearer user-token")
                .contentType(MediaType.APPLICATION_JSON).content(BODY));
    }

    private void routingAnswers(ResponseCreator answer) {
        routing.expect(requestTo("http://routing.test/api/v1/transit/routes")).andRespond(answer);
    }

    @Test
    void requiresSignIn() throws Exception {
        mvc.perform(post("/api/v1/transit/routes").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        routing.verify();
    }

    @Test
    void forwardsTheSearchAndTheTokenAndKeepsRomanianLetters() throws Exception {
        routing.expect(requestTo("http://routing.test/api/v1/transit/routes"))
                .andExpect(header("Authorization", "Bearer user-token"))
                .andExpect(content().json(BODY))
                .andRespond(withSuccess("{\"journeys\":[],\"note\":\"Piața Mărăști\"}", MediaType.APPLICATION_JSON));
        searchSignedIn().andExpect(status().isOk()).andExpect(jsonPath("$.note").value("Piața Mărăști"));
        routing.verify();
    }

    @Test
    void forwardsExplanationsWrittenForTheUser() throws Exception {
        routingAnswers(withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON).body("{\"detail\":\"Try later\"}"));
        searchSignedIn().andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.detail").value("Try later"));
    }

    @Test
    void hidesOtherRoutingServiceErrors() throws Exception {
        routingAnswers(withStatus(HttpStatus.INTERNAL_SERVER_ERROR).body("secret stack trace"));
        searchSignedIn().andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.detail").value("Public transport is unavailable right now. Please try again later."));
    }

    @Test
    void reportsATimeout() throws Exception {
        routingAnswers(withException(new SocketTimeoutException("slow")));
        searchSignedIn().andExpect(status().isBadGateway());
    }
}
