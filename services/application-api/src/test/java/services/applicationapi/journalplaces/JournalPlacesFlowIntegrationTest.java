package services.applicationapi.journalplaces;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import services.applicationapi.journalplaces.service.PlaceTextSearch;
import services.applicationapi.journalplaces.service.PlaceTextSearch.Match;
import services.applicationapi.journalplaces.service.PoiId;
import services.applicationapi.tripplan.service.groupchat.GroupChatOutboxRelay;
import tools.jackson.databind.ObjectMapper;

/**
 * The places section over HTTP against a real PostGIS database. One database plays both roles: the application
 * database (all migrations) and the map database (a small osm.features table). Only Photon is replaced.
 */
@SpringBootTest(properties = {
        "KAFKA_BOOTSTRAP_SERVERS=localhost:9092", "CONSUMER_GROUP_ID=journal-places-test", "SERVER_PORT=0",
        "ROUTING_SERVICE_URL=http://localhost:1", "SERP_API_KEY=test-key", "GEONAMES_USERNAME=test",
        "app.login.signing-secret=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "app.events.provider=recorded", "spring.kafka.listener.auto-startup=false",
        "spring.kafka.admin.auto-create=false", "POI_DATABASE_URL=", "app.journal-places.max-per-trip=2"
})
@Testcontainers(disabledWithoutDocker = true)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class JournalPlacesFlowIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer(
            DockerImageName.parse("postgis/postgis:17-3.5").asCompatibleSubstituteFor("postgres"));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @MockitoBean PlaceTextSearch textSearch;
    @MockitoBean GroupChatOutboxRelay relay;
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired @Qualifier("applicationJwtEncoder") JwtEncoder encoder;
    private MockMvc mvc;
    private String alice;
    private String bob;
    private UUID trip;

    @BeforeEach
    void fixtures() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS postgis; CREATE SCHEMA IF NOT EXISTS osm; DROP TABLE IF EXISTS osm.features");
        jdbc.execute("CREATE TABLE osm.features (osm_type text, osm_id bigint, kind text, class text, name text, geom geometry(Geometry,3857))");
        feature("N", 1, "poi", "museum", "Muzeul de Artă");
        feature("W", 2, "poi", "restaurant", "Casa Bunicii");
        feature("R", 3, "poi", "attraction", "Castelul Bran");
        feature("R", 3, "building", "yes", "Castelul Bran");
        feature("N", 4, "poi", "atm", "Bancomat");
        feature("N", 5, "building", "museum", "Not a map point");

        jdbc.execute("TRUNCATE users CASCADE");
        jdbc.execute("INSERT INTO countries(id,code,name,continent) VALUES (642,'RO','Romania','EU'),(250,'FR','France','EU') ON CONFLICT DO NOTHING");
        UUID aliceId = UUID.randomUUID();
        alice = user(aliceId, "Alice");
        bob = user(UUID.randomUUID(), "Bob");
        trip = trip(aliceId, "Cluj-Napoca", "RO");
    }

    @Test
    void searchReturnsOnlyVisitablePlacesFromTheMapInSearchOrder() throws Exception {
        when(textSearch.search("casa", "Cluj-Napoca")).thenReturn(List.of(match("W", 2, "Cluj-Napoca"), match("N", 99, "Not on map"),
                match("N", 4, null), match("N", 5, null), match("R", 3, null), match("N", 1, null)));

        send(get(path("/search")).param("q", " casa "), alice).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].poiId").value("osm:w/2")).andExpect(jsonPath("$[0].type").value("restaurant"))
                .andExpect(jsonPath("$[0].address").value("Cluj-Napoca"))
                .andExpect(jsonPath("$[0].latitude").value(org.hamcrest.Matchers.closeTo(46.77, 0.00001)))
                .andExpect(jsonPath("$[1].name").value("Castelul Bran")).andExpect(jsonPath("$[1].type").value("attraction"))
                .andExpect(jsonPath("$[2].poiId").value("osm:n/1"));
        verify(textSearch).search("casa", "Cluj-Napoca");
        send(get(path("/search")).param("q", "c"), alice).andExpect(status().isBadRequest());
        send(get(path("/search")), alice).andExpect(status().isBadRequest());
    }

    @Test
    void addsListsAndRemovesWithoutDuplicatesUpToTheLimit() throws Exception {
        String first = add("osm:n/1", "Piața Unirii 30", alice).andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Muzeul de Artă")).andExpect(jsonPath("$.type").value("museum"))
                .andExpect(jsonPath("$.address").value("Piața Unirii 30")).andReturn().getResponse().getContentAsString();
        String id = json.readTree(first).get("id").asString();
        add("osm:n/1", null, alice).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        add("osm:w/2", " ", alice).andExpect(status().isCreated()).andExpect(jsonPath("$.address").isEmpty());
        add("osm:r/3", null, alice).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("up to 2 places")));
        send(get(path("")), alice).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].poiId").value("osm:n/1")).andExpect(jsonPath("$[1].poiId").value("osm:w/2"));

        send(delete(path("/" + id)), alice).andExpect(status().isNoContent());
        send(delete(path("/" + id)), alice).andExpect(status().isNotFound());
        add("osm:r/3", null, alice).andExpect(status().isCreated());
    }

    @Test
    void simultaneousAddsCannotPassTheLimitOrDuplicateAPlace() throws Exception {
        List<Callable<Integer>> calls = java.util.stream.IntStream.range(0, 9)
                .<Callable<Integer>>mapToObj(i -> () -> add(List.of("osm:n/1", "osm:w/2", "osm:r/3").get(i % 3), null, alice)
                        .andReturn().getResponse().getStatus()).toList();
        try (var pool = Executors.newFixedThreadPool(9)) {
            for (var result : pool.invokeAll(calls)) assertThat(result.get()).isIn(200, 201, 409);
        }
        assertThat(count()).isEqualTo(2);
    }

    @Test
    void placesArePrivateToTheTripOwner() throws Exception {
        String id = json.readTree(add("osm:n/1", null, alice).andReturn().getResponse().getContentAsString()).get("id").asString();
        send(get(path("")), bob).andExpect(status().isNotFound());
        send(get(path("/search")).param("q", "casa"), bob).andExpect(status().isNotFound());
        add("osm:w/2", null, bob).andExpect(status().isNotFound());
        send(delete(path("/" + id)), bob).andExpect(status().isNotFound());
        mvc.perform(get(path(""))).andExpect(status().is4xxClientError());
        assertThat(count()).isEqualTo(1);
    }

    @Test
    void onlyMapPlacesCanBeAdded() throws Exception {
        for (String id : List.of("osm:n/99", "osm:n/4", "osm:n/5", "selected-coordinate", "osm:n/1; DROP TABLE users")) {
            add(id, null, alice).andExpect(status().isBadRequest());
        }
        add(null, null, alice).andExpect(status().isBadRequest());
        add("osm:n/1", "x".repeat(301), alice).andExpect(status().isBadRequest());
        send(post(path("")).contentType("application/json").content("nope"), alice).andExpect(status().isBadRequest());
        assertThat(count()).isZero();
    }

    @Test
    void tripsOutsideRomaniaKeepSavedPlacesButAcceptNoNewOnes() throws Exception {
        add("osm:n/1", null, alice).andExpect(status().isCreated());
        jdbc.update("UPDATE journal_trips SET destination_city = 'Paris', country_code = 'FR', country_name = 'France' WHERE id = ?", trip);
        add("osm:w/2", null, alice).andExpect(status().isConflict());
        send(get(path("/search")).param("q", "casa"), alice).andExpect(status().isConflict());
        send(get(path("")), alice).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void savedPlacesSurviveMapChangesAndDisappearWithTheTrip() throws Exception {
        add("osm:n/1", null, alice).andExpect(status().isCreated());
        jdbc.execute("DROP TABLE osm.features");
        send(get(path("")), alice).andExpect(status().isOk()).andExpect(jsonPath("$[0].name").value("Muzeul de Artă"));
        add("osm:w/2", null, alice).andExpect(status().isServiceUnavailable());
        jdbc.update("DELETE FROM journal_trips WHERE id = ?", trip);
        assertThat(count()).isZero();
    }

    @Test
    void aFailedTextSearchIsReportedAsUnavailable() throws Exception {
        when(textSearch.search(anyString(), anyString())).thenThrow(new IllegalStateException("down"));
        send(get(path("/search")).param("q", "casa"), alice).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Place search is temporarily unavailable. Please try again."));
    }

    private ResultActions add(String poiId, String address, String token) throws Exception {
        var body = new HashMap<String, Object>();
        body.put("poiId", poiId);
        body.put("address", address);
        return send(post(path("")).contentType("application/json").content(json.writeValueAsString(body)), token);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mvc.perform(request.header("Authorization", token));
    }

    private String path(String suffix) {
        return "/api/journal/trips/" + trip + "/places" + suffix;
    }

    private int count() {
        return jdbc.queryForObject("SELECT count(*) FROM journal_places", Integer.class);
    }

    private static Match match(String type, long id, String address) {
        return new Match(new PoiId(type, id), address);
    }

    private void feature(String type, long id, String kind, String placeClass, String name) {
        jdbc.update("INSERT INTO osm.features VALUES (?, ?, ?, ?, ?, ST_Transform(ST_SetSRID(ST_MakePoint(23.59, 46.77), 4326), 3857))",
                type, id, kind, placeClass, name);
    }

    private UUID trip(UUID owner, String city, String country) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO journal_trips(id, owner_id, title, description, destination_city, country_code, country_name,
                                          start_date, end_date, request_fingerprint)
                VALUES (?, ?, 'Weekend', 'Trip', ?, ?, 'Romania', '2028-02-28', '2028-02-29', 'x')
                """, id, owner, city, country);
        return id;
    }

    private String user(UUID id, String name) {
        jdbc.update("INSERT INTO users(id,username,created_at,updated_at) VALUES (?,?,now(),now())", id, name);
        var claims = JwtClaimsSet.builder().issuer("walkaround").subject(id.toString()).audience(List.of("walkaround-api"))
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(900)).claim("token_use", "access").build();
        return "Bearer " + encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
