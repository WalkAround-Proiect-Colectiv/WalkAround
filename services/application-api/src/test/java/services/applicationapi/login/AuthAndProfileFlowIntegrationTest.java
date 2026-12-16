package services.applicationapi.login;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Base64;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import services.applicationapi.register.service.GoogleIdentity;
import services.applicationapi.register.service.GoogleIdentityVerifier;
import services.applicationapi.session.repository.RefreshSessionRepository;
import services.applicationapi.user.repository.UserIdentityRepository;
import services.applicationapi.user.repository.UserRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=auth-profile-test", "SERVER_PORT=0",
        "app.registration.google.client-ids=test-client",
        "app.registration.allowed-origins=http://localhost:8081",
        "app.login.issuer=walkaround",
        "app.login.audience=walkaround-api",
        "app.login.access-token-ttl=PT15M",
        "app.login.refresh-token-ttl=P30D",
        "app.login.allowed-origins=http://localhost:8081",
        "app.login.cookie-secure=false",
        "app.login.cookie-name=walkaround_refresh",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1",
        "SERP_API_KEY=test-key",
        "GEONAMES_USERNAME=test",
        "app.events.provider=recorded",
        "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false",
        "spring.kafka.admin.fail-fast=false",
        "spring.kafka.admin.auto-create=false"
})
@Testcontainers(disabledWithoutDocker = true)
class AuthAndProfileFlowIntegrationTest {
    private static final String SIGNING_SECRET = Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef".getBytes());

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("app.login.signing-secret", () -> SIGNING_SECRET);
    }

    @MockitoBean GoogleIdentityVerifier verifier;
    @Autowired WebApplicationContext context;
    @Autowired RefreshSessionRepository refreshSessions;
    @Autowired UserIdentityRepository identities;
    @Autowired UserRepository users;
    private MockMvc mvc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        refreshSessions.deleteAll();
        identities.deleteAll();
        users.deleteAll();
        when(verifier.verify("valid-google-token")).thenReturn(
                new GoogleIdentity("sub-flow-1", "alex@example.com", "Alex", "Pop", null));
    }

    @Test
    void fullAuthRefreshProfilePreferencesAndLogoutFlow() throws Exception {
        mvc.perform(post("/api/registrations/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"valid-google-token\"}"))
                .andExpect(status().isCreated());

        MvcResult loginResult = mvc.perform(post("/api/mobile/sessions/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"valid-google-token\"}"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode loginJson = mapper.readTree(loginResult.getResponse().getContentAsString());
        String accessToken = loginJson.get("session").get("accessToken").asText();
        String refreshToken = loginJson.get("refreshToken").asText();
        assertThat(accessToken).isNotBlank();
        assertThat(refreshToken).isNotBlank();

        mvc.perform(get("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Alex"));

        MvcResult refreshResult = mvc.perform(post("/api/mobile/sessions/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode refreshJson = mapper.readTree(refreshResult.getResponse().getContentAsString());
        String rotatedRefresh = refreshJson.get("refreshToken").asText();
        assertThat(rotatedRefresh).isNotEqualTo(refreshToken);

        mvc.perform(post("/api/mobile/sessions/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isUnauthorized());

        mvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"alex_pop\",\"firstName\":\"Alex\",\"lastName\":\"Pop\",\"description\":\"Explorer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alex_pop"))
                .andExpect(jsonPath("$.description").value("Explorer"));

        mvc.perform(get("/api/users/me/preferences")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories.length()").value(8))
                .andExpect(jsonPath("$.questions.length()").value(17));

        mvc.perform(put("/api/users/me/preferences")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedOptionIds\":[\"trip_budget.budget\",\"trip_budget.comfort\"]}"))
                .andExpect(status().isBadRequest());

        mvc.perform(put("/api/users/me/preferences")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedOptionIds\":[\"trip_budget.budget\",\"place_rating.any\",\"hobbies.walking\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selectedOptionIds.length()").value(3));

        mvc.perform(post("/api/mobile/sessions/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + rotatedRefresh + "\"}"))
                .andExpect(status().isNoContent());

        mvc.perform(post("/api/mobile/sessions/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + rotatedRefresh + "\"}"))
                .andExpect(status().isUnauthorized());
    }
}
