package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=trip-group-direct-invite-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.events.provider=recorded", "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.fail-fast=false", "spring.kafka.admin.auto-create=false",
        "app.login.issuer=walkaround", "app.login.audience=walkaround-api",
        "app.trip-group-direct-invites.max-waiting=2"
})
@Testcontainers(disabledWithoutDocker = true)
class TripGroupDirectInviteFlowIntegrationTest {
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

    private User admin;
    private User dana;
    private User mihai;
    private String groupId;

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("DELETE FROM notification_inbox_outbox");
        jdbc.update("DELETE FROM notification_inbox");
        jdbc.update("DELETE FROM trip_plan_group_direct_invites");
        jdbc.update("DELETE FROM trip_plan_group_invites");
        jdbc.update("DELETE FROM trip_plan_group_members");
        jdbc.update("DELETE FROM trip_plan_groups");
        users.deleteAll();
        admin = user("Alex", "Pop", "alex_pop");
        dana = user("Dana", "Ionescu", "dana_i");
        mihai = user("Mihai", null, "Mihai_99");
        user("No", "Username", null);
        groupId = json(perform(admin, multipart("/api/trip-plan-groups").param("name", "Summer in Rome"))
                .andExpect(status().isCreated())).get("id").asText();
    }

    private User user(String first, String last, String username) {
        User user = new User(first, last, null);
        if (username != null) user.updateProfile(username, first, last, null);
        return users.save(user);
    }

    private String token(UUID userId) {
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer("walkaround").subject(userId.toString())
                .audience(List.of("walkaround-api")).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(600))
                .claim("token_use", "access").build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private ResultActions perform(User user, AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token(user.getId())));
    }

    private ResultActions invite(User as, String username) throws Exception {
        return perform(as, post("/api/trip-plan-groups/" + groupId + "/direct-invitations")
                .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"" + username + "\"}"));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return mapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private List<Map<String, Object>> notificationsOf(User user) {
        return jdbc.queryForList("SELECT source, category, title, body, target_key, target_params::text AS params "
                + "FROM notification_inbox WHERE recipient_user_id = ?", user.getId());
    }

    @Test
    void invitedUserIsNotifiedAndJoinsOnlyAfterAccepting() throws Exception {
        String inviteId = json(invite(admin, "DANA_I").andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("dana_i"))
                .andExpect(jsonPath("$.displayName").value("Dana Ionescu"))).get("id").asText();

        List<Map<String, Object>> notifications = notificationsOf(dana);
        assertThat(notifications).singleElement().satisfies(row -> {
            assertThat(row.get("category")).isEqualTo("TRIP");
            assertThat(row.get("title")).isEqualTo("Group invitation");
            assertThat(row.get("body")).isEqualTo("Alex Pop invited you to join the group “Summer in Rome”.");
            assertThat(row.get("target_key")).isEqualTo("trip_group_invite");
            assertThat((String) row.get("params")).contains(inviteId);
        });
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_inbox_outbox", Integer.class)).isEqualTo(1);

        // Not a member yet.
        perform(dana, get("/api/trip-plan-groups/" + groupId)).andExpect(status().isNotFound());
        perform(dana, get("/api/trip-group-direct-invitations")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].groupName").value("Summer in Rome"))
                .andExpect(jsonPath("$[0].invitedByName").value("Alex Pop"));
        perform(admin, get("/api/trip-plan-groups/" + groupId + "/direct-invitations"))
                .andExpect(jsonPath("$", hasSize(1)));

        perform(dana, post("/api/trip-group-direct-invitations/" + inviteId + "/accept")).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(groupId)).andExpect(jsonPath("$.memberRole").value("MEMBER"));
        perform(dana, get("/api/trip-plan-groups/" + groupId)).andExpect(status().isOk());
        perform(dana, get("/api/trip-group-direct-invitations/" + inviteId))
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        perform(dana, post("/api/trip-group-direct-invitations/" + inviteId + "/accept"))
                .andExpect(status().isConflict());
        perform(dana, get("/api/trip-group-direct-invitations")).andExpect(jsonPath("$", hasSize(0)));
        invite(admin, "dana_i").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("dana_i is already in this group"));
    }

    @Test
    void declinedOrCancelledInvitationsCanBeSentAgainWithANewNotification() throws Exception {
        String first = json(invite(admin, "dana_i").andExpect(status().isCreated())).get("id").asText();
        invite(admin, "dana_i").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("dana_i already has an invitation waiting"));
        perform(dana, post("/api/trip-group-direct-invitations/" + first + "/decline")).andExpect(status().isNoContent());
        perform(dana, get("/api/trip-group-direct-invitations/" + first)).andExpect(jsonPath("$.status").value("DECLINED"));

        String second = json(invite(admin, "dana_i").andExpect(status().isCreated())).get("id").asText();
        perform(admin, delete("/api/trip-plan-groups/" + groupId + "/direct-invitations/" + second))
                .andExpect(status().isNoContent());
        perform(dana, get("/api/trip-group-direct-invitations/" + second)).andExpect(jsonPath("$.status").value("CANCELLED"));
        perform(dana, post("/api/trip-group-direct-invitations/" + second + "/accept"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("This invitation is no longer available"));
        perform(dana, get("/api/trip-plan-groups/" + groupId)).andExpect(status().isNotFound());

        invite(admin, "dana_i").andExpect(status().isCreated());
        assertThat(notificationsOf(dana)).hasSize(3);
    }

    @Test
    void expiredInvitationsCannotBeAcceptedAndDoNotBlockANewOne() throws Exception {
        String old = json(invite(admin, "dana_i")).get("id").asText();
        jdbc.update("UPDATE trip_plan_group_direct_invites SET created_at = now() - interval '9 days', "
                + "expires_at = now() - interval '1 day' WHERE id = ?::uuid", old);
        perform(dana, get("/api/trip-group-direct-invitations/" + old)).andExpect(jsonPath("$.status").value("EXPIRED"));
        perform(dana, post("/api/trip-group-direct-invitations/" + old + "/accept")).andExpect(status().isConflict());
        perform(dana, get("/api/trip-group-direct-invitations")).andExpect(jsonPath("$", hasSize(0)));

        invite(admin, "dana_i").andExpect(status().isCreated());
        perform(dana, get("/api/trip-group-direct-invitations/" + old)).andExpect(jsonPath("$.status").value("EXPIRED"));
    }

    @Test
    void rejectsUnknownSelfInvalidAndTooManyInvitations() throws Exception {
        invite(admin, "nobody_here").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No user has the username nobody_here"));
        invite(admin, "alex_pop").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("You are already in this group"));
        invite(admin, "a b").andExpect(status().isBadRequest());
        perform(admin, post("/api/trip-plan-groups/" + groupId + "/direct-invitations")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());

        invite(admin, "dana_i").andExpect(status().isCreated());
        invite(admin, "mihai_99").andExpect(status().isCreated());
        user("Third", null, "third_user");
        invite(admin, "third_user").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("This group has too many invitations waiting. Cancel some first"));
    }

    @Test
    void onlyAdminsInviteAndOnlyTheInvitedUserCanSeeOrAnswer() throws Exception {
        String inviteId = json(invite(admin, "dana_i")).get("id").asText();
        perform(mihai, get("/api/trip-group-direct-invitations/" + inviteId)).andExpect(status().isNotFound());
        perform(mihai, post("/api/trip-group-direct-invitations/" + inviteId + "/accept")).andExpect(status().isNotFound());
        perform(mihai, post("/api/trip-group-direct-invitations/" + inviteId + "/decline")).andExpect(status().isNotFound());

        // A non-member cannot invite or look up users; a regular member is refused.
        invite(mihai, "dana_i").andExpect(status().isNotFound());
        perform(dana, post("/api/trip-group-direct-invitations/" + inviteId + "/accept")).andExpect(status().isOk());
        invite(dana, "mihai_99").andExpect(status().isForbidden());
        perform(dana, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "mi"))
                .andExpect(status().isForbidden());
        perform(dana, get("/api/trip-plan-groups/" + groupId + "/direct-invitations")).andExpect(status().isForbidden());
        mvc.perform(get("/api/trip-group-direct-invitations")).andExpect(status().isUnauthorized());
    }

    @Test
    void suggestionsMatchTheStartOfUsernamesAndSkipMembers() throws Exception {
        user("Under", "Score", "da_test");
        user("Percent", null, "dax");
        invite(admin, "dana_i").andExpect(status().isCreated());

        perform(admin, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "DA"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].username")
                        .value(org.hamcrest.Matchers.containsInAnyOrder("da_test", "dana_i", "dax")))
                .andExpect(jsonPath("$[?(@.username == 'dana_i')].invited").value(org.hamcrest.Matchers.contains(true)))
                .andExpect(jsonPath("$[?(@.username == 'dax')].invited").value(org.hamcrest.Matchers.contains(false)));
        // "_" is matched literally, not as "any character".
        perform(admin, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "da_"))
                .andExpect(jsonPath("$[*].username").value(org.hamcrest.Matchers.contains("da_test")));
        // Members, including the admin, are not suggested; too-short or invalid text returns nothing.
        perform(admin, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "al"))
                .andExpect(jsonPath("$", hasSize(0)));
        perform(admin, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "d"))
                .andExpect(jsonPath("$", hasSize(0)));
        perform(admin, get("/api/trip-plan-groups/" + groupId + "/invite-candidates").param("query", "d%"))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void linkInvitationsStillWork() throws Exception {
        String linkToken = json(perform(admin, post("/api/trip-plan-groups/" + groupId + "/invitations"))
                .andExpect(status().isCreated())).get("token").asText();
        String inviteId = json(invite(admin, "dana_i")).get("id").asText();
        perform(dana, post("/api/trip-plan-groups/invitations/accept").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + linkToken + "\"}")).andExpect(status().isOk());
        // Joining through the link first does not break the waiting invitation.
        perform(dana, post("/api/trip-group-direct-invitations/" + inviteId + "/accept")).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM trip_plan_group_members WHERE user_id = ?",
                Integer.class, dana.getId())).isEqualTo(1);
    }
}
