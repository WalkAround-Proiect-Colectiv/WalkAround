package services.applicationapi.calendar;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=calendar-flow-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.events.provider=recorded", "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.fail-fast=false", "spring.kafka.admin.auto-create=false",
        "app.login.issuer=walkaround", "app.login.audience=walkaround-api"
})
@Testcontainers(disabledWithoutDocker = true)
class CalendarFlowIntegrationTest {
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

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired @Qualifier("applicationJwtEncoder") JwtEncoder encoder;
    private MockMvc mvc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        users.deleteAll();
    }

    private String token(UUID userId) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("walkaround")
                .subject(userId.toString())
                .audience(List.of("walkaround-api"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .claim("token_use", "access")
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    @Test
    void calendarActivityCreateListAndReminderUpdateFlow() throws Exception {
        User owner = users.save(new User("Alex", "Pop", null));
        User other = users.save(new User("Dana", "Ionescu", null));
        String ownerToken = token(owner.getId());
        String otherToken = token(other.getId());

        mvc.perform(get("/api/calendar/activities")
                        .param("from", "2026-12-01T00:00:00Z")
                        .param("until", "2026-12-31T23:59:59Z"))
                .andExpect(status().isUnauthorized());

        MvcResult created = mvc.perform(post("/api/calendar/activities")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"City Walk\",\"description\":\"Old town\",\"startsAt\":\"2026-12-15T10:00:00Z\",\"endsAt\":\"2026-12-15T12:00:00Z\",\"reminders\":{\"inApp\":true,\"email\":false}}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("City Walk"))
                .andReturn();

        String activityId = mapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        mvc.perform(get("/api/calendar/activities")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .param("from", "2026-12-01T00:00:00Z")
                        .param("until", "2026-12-31T23:59:59Z"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(activityId));

        mvc.perform(put("/api/calendar/activities/" + activityId + "/reminders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"inApp\":false,\"email\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reminders.inApp").value(false))
                .andExpect(jsonPath("$.reminders.email").value(true));

        mvc.perform(put("/api/calendar/activities/" + activityId + "/reminders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"inApp\":true,\"email\":true}"))
                .andExpect(status().isNotFound());
    }
}
