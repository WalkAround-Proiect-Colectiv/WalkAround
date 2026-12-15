package services.applicationapi.tripplan;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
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
import org.springframework.jdbc.core.JdbcTemplate;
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
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=trip-group-flow-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.events.provider=recorded", "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.fail-fast=false", "spring.kafka.admin.auto-create=false",
        "app.login.issuer=walkaround", "app.login.audience=walkaround-api"
})
@Testcontainers(disabledWithoutDocker = true)
class TripGroupFlowIntegrationTest {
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
    @Autowired JdbcTemplate jdbc;
    @Autowired @Qualifier("applicationJwtEncoder") JwtEncoder encoder;
    private MockMvc mvc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("DELETE FROM trip_plan_group_invites");
        jdbc.update("DELETE FROM trip_plan_group_members");
        jdbc.update("DELETE FROM trip_plan_groups");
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
    void createGroupInvitePreviewAndAcceptFlow() throws Exception {
        User admin = users.save(new User("Alex", "Pop", null));
        User guest = users.save(new User("Dana", "Ionescu", null));
        String adminToken = token(admin.getId());
        String guestToken = token(guest.getId());

        MvcResult created = mvc.perform(multipart("/api/trip-plan-groups")
                        .param("name", "Danube Delta")
                        .param("description", "Boat trip")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Danube Delta"))
                .andReturn();
        String groupId = mapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        mvc.perform(get("/api/trip-plan-groups")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        MvcResult inviteResult = mvc.perform(post("/api/trip-plan-groups/" + groupId + "/invitations")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andReturn();
        String inviteToken = mapper.readTree(inviteResult.getResponse().getContentAsString()).get("token").asText();

        mvc.perform(post("/api/trip-plan-groups/invitations/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + guestToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + inviteToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groupName").value("Danube Delta"));

        mvc.perform(post("/api/trip-plan-groups/invitations/accept")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + guestToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + inviteToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(groupId));

        mvc.perform(get("/api/trip-plan-groups/" + groupId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + guestToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberRole").value("MEMBER"));
    }

    @Test
    void listMembersAndAssignRoleFlow() throws Exception {
        User admin = users.save(new User("Alex", "Pop", null));
        User member = users.save(new User("Dana", "Ionescu", null));
        String adminToken = token(admin.getId());
        String memberToken = token(member.getId());

        MvcResult created = mvc.perform(multipart("/api/trip-plan-groups")
                        .param("name", "Carpathians")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andReturn();
        String groupId = mapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        MvcResult inviteResult = mvc.perform(post("/api/trip-plan-groups/" + groupId + "/invitations")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andReturn();
        String inviteToken = mapper.readTree(inviteResult.getResponse().getContentAsString()).get("token").asText();

        mvc.perform(post("/api/trip-plan-groups/invitations/accept")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + memberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + inviteToken + "\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/trip-plan-groups/" + groupId + "/members")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + memberToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));

        mvc.perform(put("/api/trip-plan-groups/" + groupId + "/members/" + admin.getId() + "/role")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + memberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/trip-plan-groups/" + groupId + "/members/" + member.getId() + "/role")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"MEMBER\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(put("/api/trip-plan-groups/" + groupId + "/members/" + member.getId() + "/role")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/trip-plan-groups/" + groupId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + memberToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberRole").value("ADMIN"));
    }
}
