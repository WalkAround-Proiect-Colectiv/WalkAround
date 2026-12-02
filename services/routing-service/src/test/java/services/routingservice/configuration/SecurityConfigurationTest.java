package services.routingservice.configuration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.Filter;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import services.routingservice.dangerouszone.controllers.DangerousZoneController;
import services.routingservice.dangerouszone.service.DangerousZoneService;
import services.routingservice.routecalculation.controllers.RouteController;
import services.routingservice.routecalculation.service.RouteService;

class SecurityConfigurationTest {
    private static final byte[] SECRET = "0123456789abcdef0123456789abcdef".getBytes();
    private static final String BASE64_SECRET = Base64.getEncoder().encodeToString(SECRET);
    private static final String ISSUER = "walkaround";
    private static final String AUDIENCE = "walkaround-api";

    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import(SecurityConfiguration.class)
    static class TestConfiguration {
        @Bean
        DangerousZoneService dangerousZoneService() {
            return mock(DangerousZoneService.class);
        }

        @Bean
        DangerousZoneController dangerousZoneController(DangerousZoneService service) {
            return new DangerousZoneController(service);
        }

        @Bean
        RouteService routeService() {
            return mock(RouteService.class);
        }

        @Bean
        RouteController routeController(RouteService service) {
            return new RouteController(service);
        }
    }

    @BeforeEach
    void setup() {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.setEnvironment(new MockEnvironment()
                .withProperty("app.login.signing-secret", BASE64_SECRET)
                .withProperty("app.login.issuer", ISSUER)
                .withProperty("app.login.audience", AUDIENCE));
        context.register(TestConfiguration.class);
        context.refresh();

        DangerousZoneService zones = context.getBean(DangerousZoneService.class);
        when(zones.getHeatmapData()).thenReturn(List.of());
        RouteService routes = context.getBean(RouteService.class);
        when(routes.calculatePedestrianRoute(any())).thenReturn("{\"trip\":{}}");

        Filter securityFilterChain = context.getBean("springSecurityFilterChain", Filter.class);
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilterChain).build();
    }

    @AfterEach
    void close() {
        context.close();
    }

    private static String mintToken(String issuer, String audience, String tokenUse) {
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(SECRET, "HmacSHA256")));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(UUID.randomUUID().toString())
                .audience(List.of(audience))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .claim("token_use", tokenUse)
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    @Test
    void jwtDecoderAcceptsValidAccessTokenAndRejectsInvalidClaims() {
        SecurityConfiguration config = new SecurityConfiguration();
        JwtDecoder decoder = config.applicationJwtDecoder(BASE64_SECRET, ISSUER, AUDIENCE);

        Jwt decoded = decoder.decode(mintToken(ISSUER, AUDIENCE, "access"));
        assertThat(decoded.getClaimAsString("token_use")).isEqualTo("access");

        assertThatThrownBy(() -> decoder.decode(mintToken("wrong-issuer", AUDIENCE, "access")))
                .isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(mintToken(ISSUER, "wrong-audience", "access")))
                .isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(mintToken(ISSUER, AUDIENCE, "group_chat")))
                .isInstanceOf(JwtException.class);

        JwtDecoder unconfigured = config.applicationJwtDecoder("", ISSUER, AUDIENCE);
        assertThatThrownBy(() -> unconfigured.decode("any.token.value"))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void featureEndpointsRequireValidAccessToken() throws Exception {
        String validToken = mintToken(ISSUER, AUDIENCE, "access");
        String groupChatToken = mintToken(ISSUER, AUDIENCE, "group_chat");
        String routeBody = "{\"start\":{\"lat\":46.77,\"lng\":23.59},\"end\":{\"lat\":46.78,\"lng\":23.60},\"avoidDanger\":false}";

        mvc.perform(get("/api/v1/dangerous-zones")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/routes/pedestrian")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(routeBody))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/v1/dangerous-zones")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + groupChatToken))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/v1/dangerous-zones")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + validToken))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/routes/pedestrian")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + validToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(routeBody))
                .andExpect(status().isOk());
    }
}
