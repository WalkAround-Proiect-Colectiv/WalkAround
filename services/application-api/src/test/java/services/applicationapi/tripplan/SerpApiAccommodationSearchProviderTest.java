package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.applicationapi.tripplan.configurations.AccommodationSearchProperties;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchProvider.AccommodationOffer;
import services.applicationapi.tripplan.service.accommodationsearch.SerpApiAccommodationSearchProvider;
import services.applicationapi.tripplan.service.exceptions.AccommodationSearchUnavailableException;

class SerpApiAccommodationSearchProviderTest {

    @Test
    void constructorRejectsBlankApiKey() {
        RestClient client = RestClient.builder().baseUrl("https://serpapi.test").build();
        assertThatThrownBy(() -> new SerpApiAccommodationSearchProvider(
                client, new AccommodationSearchProperties(" ", 5)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void searchEncodesFilterQueryParamsAndParsesValidOffers() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://serpapi.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        SerpApiAccommodationSearchProvider provider = new SerpApiAccommodationSearchProvider(
                builder.build(), new AccommodationSearchProperties("secret-key", 5));

        LocalDate checkIn = LocalDate.of(2026, 12, 20);
        LocalDate checkOut = LocalDate.of(2026, 12, 22);

        server.expect(once(), requestTo(allOf(
                containsString("/search.json"),
                containsString("sort_by=8"),
                containsString("property_types=13,17"),
                containsString("rating=9"),
                containsString("amenities=1,35"))))
                .andRespond(withSuccess("""
                        {
                          "search_metadata": {"status": "Success"},
                          "properties": [
                            {
                              "name": "Boutique Place",
                              "type": "Boutique hotel",
                              "total_rate": {"extracted_after_taxes_fees": 180.50},
                              "link": "https://hotel.example.com",
                              "property_token": "tok-1"
                            },
                            {
                              "name": "Unsafe Link Place",
                              "type": "Resort",
                              "total_rate": {"extracted_after_taxes_fees": 210},
                              "link": "javascript:alert(1)",
                              "property_token": "tok-2"
                            },
                            {
                              "name": "Missing Token",
                              "type": "Hotel",
                              "total_rate": {"extracted_after_taxes_fees": 99},
                              "property_token": ""
                            }
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));

        List<AccommodationOffer> offers = provider.search(
                "Cluj-Napoca, Romania", checkIn, checkOut, 2,
                Set.of(AccommodationPropertyType.RESORT, AccommodationPropertyType.BOUTIQUE_HOTEL),
                AccommodationGuestRating.AT_LEAST_4_5,
                Set.of(AccommodationAmenity.FREE_WIFI, AccommodationAmenity.FREE_PARKING),
                AccommodationSortOrder.HIGHEST_RATING);

        assertThat(offers).hasSize(2);
        assertThat(offers.get(0).propertyWebsiteUrl()).isEqualTo("https://hotel.example.com");
        assertThat(offers.get(1).propertyWebsiteUrl()).isNull();
        server.verify();
    }

    @Test
    void searchOmitsEmptyFiltersAndThrowsUnavailableOnServerError() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://serpapi.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        SerpApiAccommodationSearchProvider provider = new SerpApiAccommodationSearchProvider(
                builder.build(), new AccommodationSearchProperties("secret-key", 5));

        LocalDate checkIn = LocalDate.of(2026, 12, 20);
        LocalDate checkOut = LocalDate.of(2026, 12, 22);

        server.expect(once(), requestTo(allOf(
                containsString("sort_by=13"),
                not(containsString("property_types=")),
                not(containsString("rating=")),
                not(containsString("amenities=")))))
                .andRespond(withSuccess("{\"search_metadata\":{\"status\":\"Success\"},\"properties\":[]}",
                        MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(containsString("sort_by=3")))
                .andRespond(withServerError());

        assertThat(provider.search("Cluj", checkIn, checkOut, 2,
                Set.of(), null, Set.of(), AccommodationSortOrder.MOST_REVIEWED)).isEmpty();

        assertThatThrownBy(() -> provider.search("Cluj", checkIn, checkOut, 2,
                null, null, null, AccommodationSortOrder.LOWEST_PRICE))
                .isInstanceOf(AccommodationSearchUnavailableException.class);
        server.verify();
    }
}
