package services.applicationapi.journalplaces;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.applicationapi.journalplaces.service.PhotonPlaceTextSearch;
import services.applicationapi.journalplaces.service.PlaceTextSearch.Match;
import services.applicationapi.journalplaces.service.PoiId;

class PhotonPlaceTextSearchTest {

    private static final String CITY = """
            {"features":[{"geometry":{"coordinates":[23.59,46.77]},"properties":{"osm_type":"R","osm_id":1}}]}
            """;
    private static final String EMPTY = "{\"features\":[]}";

    private MockRestServiceServer server;
    private PhotonPlaceTextSearch search;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://photon.test");
        server = MockRestServiceServer.bindTo(builder).build();
        search = new PhotonPlaceTextSearch(builder.build());
    }

    @Test
    void prefersTheTripCityLooksItUpOnceAndKeepsRomanianResults() {
        server.expect(requestTo(containsString("place:city"))).andRespond(withSuccess(CITY, MediaType.APPLICATION_JSON));
        server.expect(queryParam("q", "muzeu%20%26%20art%C4%83")).andExpect(queryParam("lat", "46.77"))
                .andExpect(queryParam("lon", "23.59")).andExpect(queryParam("countrycode", "ro"))
                .andRespond(withSuccess("""
                        {"features":[
                          {"properties":{"osm_type":"N","osm_id":10,"countrycode":"RO","street":"Piața Unirii","housenumber":"30","city":"Cluj-Napoca","county":"Cluj"}},
                          {"properties":{"osm_type":"N","osm_id":10,"countrycode":"RO"}},
                          {"properties":{"osm_type":"W","osm_id":11,"countrycode":"HU"}},
                          {"properties":{"osm_type":"X","osm_id":12,"countrycode":"RO"}},
                          {"properties":{"osm_type":"R","osm_id":13,"countrycode":"RO"}}]}
                        """, MediaType.APPLICATION_JSON));
        server.expect(queryParam("lat", "46.77")).andRespond(withSuccess(EMPTY, MediaType.APPLICATION_JSON));

        assertThat(search.search("muzeu & artă", "Cluj-Napoca")).containsExactly(
                new Match(new PoiId("N", 10), "Piața Unirii 30, Cluj-Napoca, Cluj"), new Match(new PoiId("R", 13), null));
        assertThat(search.search("altceva", "cluj-napoca")).isEmpty();
        server.verify();
    }

    @Test
    void searchesWithoutTheCityWhenItCannotBeLocated() {
        server.expect(requestTo(containsString("place:city"))).andRespond(withServerError());
        server.expect(requestTo(org.hamcrest.Matchers.not(containsString("lat="))))
                .andRespond(withSuccess(EMPTY, MediaType.APPLICATION_JSON));

        assertThat(search.search("muzeu", "Cluj-Napoca")).isEmpty();
        server.verify();
    }

    @Test
    void reportsAFailedOrUnreadableSearch() {
        server.expect(requestTo(containsString("place:city"))).andRespond(withSuccess(CITY, MediaType.APPLICATION_JSON));
        server.expect(queryParam("q", "muzeu")).andRespond(withServerError());
        server.expect(queryParam("q", "muzeu")).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> search.search("muzeu", "Cluj-Napoca")).isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> search.search("muzeu", "Cluj-Napoca")).isInstanceOf(RuntimeException.class);
    }

    @Test
    void acceptsOnlyMapIds() {
        assertThat(PoiId.parse("osm:n/123")).contains(new PoiId("N", 123));
        assertThat(new PoiId("W", 5)).hasToString("osm:w/5");
        for (String invalid : new String[]{null, "", "osm:x/1", "osm:n/0", "osm:n/-1", "osm:N/1", "osm:n/9999999999999999999", "osm:n/1 "}) {
            assertThat(PoiId.parse(invalid)).as("%s", invalid).isEmpty();
        }
    }
}
