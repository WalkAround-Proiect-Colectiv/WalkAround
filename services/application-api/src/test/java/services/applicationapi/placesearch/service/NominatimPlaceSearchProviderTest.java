package services.applicationapi.placesearch.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.applicationapi.placesearch.dto.PlaceSearchResult;

class NominatimPlaceSearchProviderTest {

    private final RestClient.Builder builder = RestClient.builder().baseUrl("https://nominatim.openstreetmap.org");
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final NominatimPlaceSearchProvider provider = new NominatimPlaceSearchProvider(builder.build());

    @Test
    void mapsSearchResultsAndKeepsOnlyRomanianPlacesInsideCoverage() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/search")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("q", "Piata%20Unirii"))
                .andExpect(queryParam("countrycodes", "ro"))
                .andExpect(queryParam("limit", "5"))
                .andExpect(queryParam("format", "jsonv2"))
                .andRespond(withSuccess("""
                        [
                          {"lat":"46.7699","lon":"23.5899","name":"Piața Unirii","type":"square",
                           "address":{"road":"Piața Unirii","city":"Cluj-Napoca","state":"Cluj County",
                                      "country":"Romania","country_code":"ro"}},
                          {"lat":"47.0105","lon":"28.8638","name":"Chișinău","type":"city",
                           "address":{"city":"Chișinău","country":"Moldova","country_code":"md"}},
                          {"lat":"48.8566","lon":"2.3522","name":"Paris","type":"city",
                           "address":{"city":"Paris","country":"France","country_code":"fr"}},
                          {"lat":"not-a-number","lon":"23.5","name":"Broken",
                           "address":{"country_code":"ro"}}
                        ]
                        """, MediaType.APPLICATION_JSON));

        List<PlaceSearchResult> results = provider.search("Piata Unirii", 46.77, 23.59, 14, 5);

        assertThat(results).containsExactly(new PlaceSearchResult(
                "Piața Unirii", "Piața Unirii · Cluj-Napoca · Cluj County · Romania · square", 46.7699, 23.5899));
        server.verify();
    }

    @Test
    void anEmptyAnswerIsNotAnError() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/search")))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(provider.search("zzzzzz", 46.77, 23.59, 14, 5)).isEmpty();
        server.verify();
    }

    @Test
    void reportsServerErrorsAsUnavailable() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/search")))
                .andRespond(withServerError());

        assertThatThrownBy(() -> provider.search("Cluj", 46.77, 23.59, 14, 5))
                .isInstanceOf(PlaceSearchUnavailableException.class);
        server.verify();
    }

    @Test
    void reportsAnUnexpectedBodyAsUnavailable() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/search")))
                .andRespond(withSuccess("{\"error\":\"nope\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> provider.search("Cluj", 46.77, 23.59, 14, 5))
                .isInstanceOf(PlaceSearchUnavailableException.class);
        server.verify();
    }

    @Test
    void reverseReturnsTheNameOfThePlaceAtTheCoordinates() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/reverse")))
                .andExpect(queryParam("format", "jsonv2"))
                .andExpect(queryParam("accept-language", "en"))
                .andRespond(withSuccess("""
                        {"name":"","type":"house",
                         "address":{"road":"Strada Memorandumului","city":"Cluj-Napoca","state":"Cluj County",
                                    "country":"Romania","country_code":"ro"}}
                        """, MediaType.APPLICATION_JSON));

        PlaceSearchResult result = provider.reverse(46.7712, 23.5899);

        assertThat(result.name()).isEqualTo("Strada Memorandumului");
        assertThat(result.detail()).isEqualTo("Strada Memorandumului · Cluj-Napoca · Cluj County · Romania · house");
        assertThat(result.latitude()).isEqualTo(46.7712);
        assertThat(result.longitude()).isEqualTo(23.5899);
        server.verify();
    }

    @Test
    void reverseTreatsNominatimsNothingFoundAnswerAsUnavailable() {
        server.expect(once(), requestTo(Matchers.startsWith("https://nominatim.openstreetmap.org/reverse")))
                .andRespond(withSuccess("{\"error\":\"Unable to geocode\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> provider.reverse(46.7712, 23.5899))
                .isInstanceOf(PlaceSearchUnavailableException.class);
        server.verify();
    }

    @Test
    void reverseRejectsLocationsOutsideTheCoverageWithoutCallingTheApi() {
        assertThatThrownBy(() -> provider.reverse(48.8566, 2.3522)).isInstanceOf(InvalidPlaceSearchException.class);
        server.verify();
    }
}
