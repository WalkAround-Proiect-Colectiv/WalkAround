package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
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
import services.applicationapi.events.model.Locality;
import services.applicationapi.events.service.locality.LocalityResolver;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092",
        "CONSUMER_GROUP_ID=events-rec-test",
        "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://localhost:1",
        "SERP_API_KEY=test-key",
        "GEONAMES_USERNAME=test",
        "app.login.signing-secret=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "app.events.provider=recorded",
        "app.ai.enabled=false",
        "spring.kafka.admin.auto-create=false",
        "spring.kafka.listener.auto-startup=false",
        "spring.task.scheduling.enabled=false"
})
@Testcontainers(disabledWithoutDocker = true)
class EventsRecommendationIntegrationTest {

    private static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");
    private static final Instant NOW = LocalDateTime.of(2026, 11, 5, 9, 0).atZone(ZONE).toInstant();
    private static final Locality CLUJ = new Locality("RO/cluj/cluj-napoca", "Cluj-Napoca", "Cluj", "RO");

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @MockitoBean LocalityResolver localityResolver;
    @MockitoBean(name = "eventsClock") Clock clock;

    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;
    @Autowired @Qualifier("applicationJwtEncoder") JwtEncoder jwtEncoder;

    private MockMvc mvc;
    private UUID userId;
    private String token;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("DELETE FROM event_interactions");
        jdbc.update("DELETE FROM event_interests");
        jdbc.update("DELETE FROM users");
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO users (id, created_at, updated_at) VALUES (?, now(), now())", userId);
        token = accessToken(userId);
        when(clock.instant()).thenReturn(NOW);
        when(clock.getZone()).thenReturn(ZONE);
        when(localityResolver.resolve(anyDouble(), anyDouble())).thenReturn(Optional.of(CLUJ));
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/events/recommendations").param("lat", "46.77").param("lng", "23.59"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validatesDateRange() throws Exception {
        mvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .param("from", "2026-11-10")
                        .param("until", "2026-11-06")
                        .header("Authorization", bearer()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void persistsLocalitySnapshotWhenRecommendationsHitsColdCache() throws Exception {
        Locality brasov = new Locality("RO/brasov/brasov", "Brașov", "Brașov", "RO");
        jdbc.update("DELETE FROM event_locality_snapshots WHERE locality_key = ?", brasov.key());
        when(localityResolver.resolve(anyDouble(), anyDouble())).thenReturn(Optional.of(brasov));

        mvc.perform(get("/api/events/recommendations")
                        .param("lat", "45.65")
                        .param("lng", "25.61")
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isNotEmpty());

        Integer count = jdbc.queryForObject(
                "SELECT count(*) FROM event_locality_snapshots WHERE locality_key = ?",
                Integer.class,
                brasov.key()
        );
        assertThat(count).isEqualTo(1);
    }

    @Test
    void recommendsWithRulesRecordsInteractionsAndRespectsLocalityScope() throws Exception {
        JsonNode nearby = json(mvc.perform(get("/api/events/nearby")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn());

        JsonNode events = nearby.get("events");
        assertThat(events).isNotEmpty();
        String destEventKey = events.get(0).get("key").asString();
        String detailEventKey = events.size() > 1 ? events.get(1).get("key").asString() : destEventKey;

        mvc.perform(put("/api/events/interests")
                        .header("Authorization", bearer())
                        .contentType("application/json")
                        .content("{\"localityKey\":\"" + CLUJ.key() + "\",\"eventKey\":\"" + destEventKey + "\"}"))
                .andExpect(status().isOk());

        assertThat(countInteractions("SAVED")).isEqualTo(1);

        // Saved event from another locality must never be returned as a destination candidate.
        jdbc.update(
                "INSERT INTO event_interests (id, user_id, event_key, locality_key, title, starts_at, all_day, created_at) "
                        + "VALUES (?, ?, 'other-town-jazz', 'RO/sibiu/sibiu', 'Sibiu Jazz Night', ?, false, now())",
                UUID.randomUUID(), userId, java.sql.Timestamp.from(NOW.plusSeconds(86400))
        );

        JsonNode rec = json(mvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .param("limit", "10")
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.strategy").value("RULES"))
                .andExpect(jsonPath("$.locality.key").value(CLUJ.key()))
                .andReturn());

        JsonNode items = rec.get("items");
        assertThat(items).isNotEmpty();
        boolean foundDestSaved = false;
        for (JsonNode item : items) {
            assertThat(item.get("key").asString()).isNotEqualTo("other-town-jazz");
            if (item.get("key").asString().equals(destEventKey)) {
                foundDestSaved = true;
                assertThat(item.get("interested").asBoolean()).isTrue();
            }
        }
        assertThat(foundDestSaved).isTrue();

        // Opening details twice on the same UTC day writes only one VIEWED row.
        mvc.perform(get("/api/events/details")
                        .param("localityKey", CLUJ.key())
                        .param("eventKey", detailEventKey)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/events/details")
                        .param("localityKey", CLUJ.key())
                        .param("eventKey", detailEventKey)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());

        assertThat(countInteractions("VIEWED")).isEqualTo(1);

        mvc.perform(delete("/api/events/interests/" + destEventKey)
                        .header("Authorization", bearer()))
                .andExpect(status().isNoContent());

        assertThat(countInteractions("UNSAVED")).isEqualTo(1);
    }

    private int countInteractions(String type) {
        Integer count = jdbc.queryForObject(
                "SELECT count(*) FROM event_interactions WHERE user_id = ? AND interaction_type = ?",
                Integer.class,
                userId,
                type
        );
        return count == null ? 0 : count;
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private String bearer() {
        return "Bearer " + token;
    }

    private String accessToken(UUID subject) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("walkaround")
                .subject(subject.toString())
                .audience(List.of("walkaround-api"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(900))
                .claim("token_use", "access")
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }
}
