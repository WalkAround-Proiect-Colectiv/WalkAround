package services.applicationapi.tripplan;

import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.annotation.DirtiesContext;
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
import services.applicationapi.poiimages.service.PoiImageStorage;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageNormalizer;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageStorage;
import services.applicationapi.tripplan.service.groupchat.GroupChatOutboxRelay;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=group-chat-features-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://127.0.0.1:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.login.signing-secret=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "app.events.provider=recorded", "app.events.reminders-enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.fail-fast=false", "spring.kafka.admin.auto-create=false",
        "app.login.issuer=walkaround", "app.login.audience=walkaround-api"
})
@Testcontainers(disabledWithoutDocker = true)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GroupChatFeaturesFlowIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired @Qualifier("applicationJwtEncoder") JwtEncoder encoder;
    @MockitoBean GroupChatOutboxRelay relay;
    @MockitoBean GroupChatImageStorage storage;
    @MockitoBean GroupChatImageNormalizer normalizer;
    @MockitoBean PoiImageStorage poiStorage;

    private MockMvc mvc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.execute("TRUNCATE users CASCADE");
        when(normalizer.normalize(any())).thenReturn(
                new GroupChatImageNormalizer.NormalizedImage(new byte[]{1, 2, 3}, "a".repeat(64), 16, 16));
        when(storage.upload(any(), any(), any())).thenAnswer(call ->
                new GroupChatImageStorage.UploadedImage("file_" + call.getArgument(1), "/test/" + call.getArgument(1) + ".jpg"));
        when(storage.signedUrl(anyString())).thenReturn("https://images.example/signed.jpg");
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

    private String createGroup(String bearer, String name) throws Exception {
        MvcResult res = mvc.perform(multipart("/api/trip-plan-groups")
                        .param("name", name)
                        .header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isCreated())
                .andReturn();
        return mapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    @Test
    void locationSharingForwardingAndMediaSectionFlows() throws Exception {
        User alice = users.save(new User("Alice", "Pop", null));
        User bob = users.save(new User("Bob", "Ionescu", null));
        String aliceBearer = "Bearer " + token(alice.getId());
        String bobBearer = "Bearer " + token(bob.getId());

        String sourceGroup = createGroup(aliceBearer, "Source Trip");
        String targetGroup = createGroup(aliceBearer, "Target Trip");
        String bobGroup = createGroup(bobBearer, "Bob Trip");

        // 1. Share location & validate coordinates
        UUID locMsgId = UUID.randomUUID();
        mvc.perform(post("/api/trip-plan-groups/" + sourceGroup + "/chat/messages/locations")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "messageId": "%s",
                                  "body": "Meet at Central Park",
                                  "location": {
                                    "latitude": 46.77,
                                    "longitude": 23.59,
                                    "title": "Central Park",
                                    "description": "Cluj-Napoca"
                                  }
                                }
                                """.formatted(locMsgId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.messageType").value("LOCATION"))
                .andExpect(jsonPath("$.location.title").value("Central Park"));

        mvc.perform(post("/api/trip-plan-groups/" + sourceGroup + "/chat/messages/locations")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "messageId": "%s",
                                  "body": "Bad coords",
                                  "location": { "latitude": 120.0, "longitude": 23.59, "title": "Bad" }
                                }
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest());

        // 2. Forward text & location messages; reject poll & non-member source group
        UUID textMsgId = UUID.randomUUID();
        mvc.perform(post("/api/trip-plan-groups/" + sourceGroup + "/chat/messages")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","body":"Pack raincoats","messageType":"TEXT"}
                                """.formatted(textMsgId)))
                .andExpect(status().isCreated());

        UUID pollMsgId = UUID.randomUUID();
        mvc.perform(post("/api/trip-plan-groups/" + sourceGroup + "/chat/messages")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","body":"Day?","messageType":"POLL","options":["Sat","Sun"]}
                                """.formatted(pollMsgId)))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/trip-plan-groups/" + targetGroup + "/chat/messages/forward")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","sourceGroupId":"%s","sourceMessageId":"%s"}
                                """.formatted(UUID.randomUUID(), sourceGroup, textMsgId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.forwarded").value(true))
                .andExpect(jsonPath("$.body").value("Pack raincoats"));

        mvc.perform(post("/api/trip-plan-groups/" + targetGroup + "/chat/messages/forward")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","sourceGroupId":"%s","sourceMessageId":"%s"}
                                """.formatted(UUID.randomUUID(), sourceGroup, locMsgId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.forwarded").value(true))
                .andExpect(jsonPath("$.messageType").value("LOCATION"))
                .andExpect(jsonPath("$.location.title").value("Central Park"));

        mvc.perform(post("/api/trip-plan-groups/" + targetGroup + "/chat/messages/forward")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","sourceGroupId":"%s","sourceMessageId":"%s"}
                                """.formatted(UUID.randomUUID(), sourceGroup, pollMsgId)))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/trip-plan-groups/" + bobGroup + "/chat/messages/forward")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId":"%s","sourceGroupId":"%s","sourceMessageId":"%s"}
                                """.formatted(UUID.randomUUID(), sourceGroup, textMsgId)))
                .andExpect(status().isNotFound());

        // 3. Media section pagination & type validation
        MockMultipartFile file = new MockMultipartFile("image", "photo.jpg", "image/jpeg", new byte[]{1, 2, 3});
        mvc.perform(multipart("/api/trip-plan-groups/" + sourceGroup + "/chat/messages/images")
                        .file(file)
                        .param("messageId", UUID.randomUUID().toString())
                        .param("caption", "First")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer))
                .andExpect(status().isCreated());
        mvc.perform(multipart("/api/trip-plan-groups/" + sourceGroup + "/chat/messages/images")
                        .file(file)
                        .param("messageId", UUID.randomUUID().toString())
                        .param("caption", "Second")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer))
                .andExpect(status().isCreated());

        MvcResult mediaPage = mvc.perform(get("/api/trip-plan-groups/" + sourceGroup + "/chat/media")
                        .param("type", "IMAGE")
                        .param("limit", "1")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].body").value("Second"))
                .andReturn();

        long nextCursor = mapper.readTree(mediaPage.getResponse().getContentAsString())
                .get("nextBeforeSequence").asLong();

        mvc.perform(get("/api/trip-plan-groups/" + sourceGroup + "/chat/media")
                        .param("type", "IMAGE")
                        .param("limit", "1")
                        .param("beforeSequence", String.valueOf(nextCursor))
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].body").value("First"));

        mvc.perform(get("/api/trip-plan-groups/" + sourceGroup + "/chat/media")
                        .param("type", "TEXT")
                        .header(HttpHeaders.AUTHORIZATION, aliceBearer))
                .andExpect(status().isBadRequest());
    }
}
