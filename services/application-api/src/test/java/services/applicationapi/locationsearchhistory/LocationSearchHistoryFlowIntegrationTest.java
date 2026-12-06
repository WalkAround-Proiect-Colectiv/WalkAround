package services.applicationapi.locationsearchhistory;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import services.applicationapi.locationsearchhistory.service.LocationSearchHistoryServiceImpl;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=location-history-flow-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.events.provider=recorded", "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.fail-fast=false", "spring.kafka.admin.auto-create=false",
        "app.login.issuer=walkaround", "app.login.audience=walkaround-api"
})
@Testcontainers(disabledWithoutDocker = true)
class LocationSearchHistoryFlowIntegrationTest {
    private static final String SIGNING_SECRET = Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private static final String BASE = "/api/location-search-history";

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

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        users.deleteAll();
    }

    private String bearer(UUID userId) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("walkaround")
                .subject(userId.toString())
                .audience(List.of("walkaround-api"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .claim("token_use", "access")
                .build();
        return "Bearer " + encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private void recordSearch(String jwt, String query) throws Exception {
        mvc.perform(post(BASE + "/searches").header(HttpHeaders.AUTHORIZATION, jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"query\":\"" + query + "\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void recordsListsDeduplicatesAndClearsHistoryPerUser() throws Exception {
        User user = users.save(new User("Alex", "Pop", null));
        User other = users.save(new User("Ana", "Ionescu", null));
        String jwt = bearer(user.getId());

        recordSearch(jwt, "Cluj");
        recordSearch(jwt, "46.7712, 23.6236");
        recordSearch(jwt, "cluj");

        mvc.perform(post(BASE + "/views").header(HttpHeaders.AUTHORIZATION, jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Piața Unirii","detail":"Cluj-Napoca","latitude":46.7697,"longitude":23.5897}
                                """))
                .andExpect(status().isNoContent());

        mvc.perform(get(BASE).header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.searches", hasSize(2)))
                .andExpect(jsonPath("$.searches[0].query").value("cluj"))
                .andExpect(jsonPath("$.searches[1].query").value("46.7712, 23.6236"))
                .andExpect(jsonPath("$.views", hasSize(1)))
                .andExpect(jsonPath("$.views[0].name").value("Piața Unirii"))
                .andExpect(jsonPath("$.views[0].latitude").value(46.7697));

        mvc.perform(get(BASE).header(HttpHeaders.AUTHORIZATION, bearer(other.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.searches", hasSize(0)))
                .andExpect(jsonPath("$.views", hasSize(0)));

        mvc.perform(delete(BASE + "/searches").header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(status().isNoContent());
        mvc.perform(get(BASE).header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(jsonPath("$.searches", hasSize(0)))
                .andExpect(jsonPath("$.views", hasSize(1)));

        mvc.perform(delete(BASE + "/views").header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(status().isNoContent());
        mvc.perform(get(BASE).header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(jsonPath("$.views", hasSize(0)));
    }

    @Test
    void keepsOnlyTheNewestEntries() throws Exception {
        User user = users.save(new User("Alex", "Pop", null));
        String jwt = bearer(user.getId());
        int total = LocationSearchHistoryServiceImpl.MAX_ENTRIES + 3;
        for (int i = 0; i < total; i++) recordSearch(jwt, "Place " + i);

        mvc.perform(get(BASE).header(HttpHeaders.AUTHORIZATION, jwt))
                .andExpect(jsonPath("$.searches", hasSize(LocationSearchHistoryServiceImpl.MAX_ENTRIES)))
                .andExpect(jsonPath("$.searches[0].query").value("Place " + (total - 1)));
    }

    @Test
    void rejectsInvalidInputAndAnonymousRequests() throws Exception {
        User user = users.save(new User("Alex", "Pop", null));
        String jwt = bearer(user.getId());

        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/searches").header(HttpHeaders.AUTHORIZATION, jwt)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"query\":\"  \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/views").header(HttpHeaders.AUTHORIZATION, jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Place\",\"latitude\":120,\"longitude\":23}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/views").header(HttpHeaders.AUTHORIZATION, jwt)
                        .contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isBadRequest());
    }
}
