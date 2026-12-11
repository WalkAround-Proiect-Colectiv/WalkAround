package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.tripplan.configurations.AccommodationSearchProperties;
import services.applicationapi.tripplan.dto.AccommodationOfferResponse;
import services.applicationapi.tripplan.dto.AccommodationSearchRequest;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationCityValidator;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationCityValidator.ValidatedCity;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchProvider;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchProvider.AccommodationDetails;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchProvider.AccommodationOffer;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchProvider.BookingOption;
import services.applicationapi.tripplan.service.accommodationsearch.AccommodationSearchServiceImpl;
import services.applicationapi.tripplan.service.exceptions.InvalidAccommodationSearchException;

class AccommodationSearchServiceTest {

    private AccommodationCityValidator cityValidator;
    private AccommodationSearchProvider provider;
    private AccommodationSearchServiceImpl service;

    @BeforeEach
    void setup() {
        cityValidator = mock(AccommodationCityValidator.class);
        provider = mock(AccommodationSearchProvider.class);
        service = new AccommodationSearchServiceImpl(
                cityValidator, provider, new AccommodationSearchProperties("key", 5));
    }

    @Test
    void searchValidatesDateAndCity() {
        LocalDate yesterday = LocalDate.now().minusDays(1);
        assertThatThrownBy(() -> service.search(new AccommodationSearchRequest(
                "Cluj", "RO", yesterday, 2, new BigDecimal("200"), 2,
                null, null, null, null)))
                .isInstanceOf(InvalidAccommodationSearchException.class);

        LocalDate tomorrow = LocalDate.now().plusDays(1);
        assertThatThrownBy(() -> service.search(new AccommodationSearchRequest(
                "1234", "RO", tomorrow, 2, new BigDecimal("200"), 2,
                null, null, null, null)))
                .isInstanceOf(InvalidAccommodationSearchException.class);
    }

    @Test
    void searchForwardsFiltersFiltersBudgetAndRatingAndSortsByRequestedOrder() {
        LocalDate checkIn = LocalDate.now().plusDays(10);
        LocalDate checkOut = checkIn.plusDays(3);
        Set<AccommodationPropertyType> types = Set.of(AccommodationPropertyType.BOUTIQUE_HOTEL);
        Set<AccommodationAmenity> amenities = Set.of(AccommodationAmenity.FREE_WIFI);

        when(cityValidator.validate("Cluj", "RO"))
                .thenReturn(new ValidatedCity("Cluj-Napoca", "Romania", 46.77, 23.59));

        when(provider.search(
                "Cluj-Napoca, Romania", checkIn, checkOut, 2,
                types, AccommodationGuestRating.AT_LEAST_4_0, amenities,
                AccommodationSortOrder.HIGHEST_RATING))
                .thenReturn(List.of(
                        new AccommodationOffer("Too Expensive", "Hotel", new BigDecimal("500"), null, "tok-exp"),
                        new AccommodationOffer("No Token", "Hotel", new BigDecimal("100"), null, " "),
                        new AccommodationOffer("Low Rating", "Hotel", new BigDecimal("120"), null, "tok-low"),
                        new AccommodationOffer("Over Budget Opts", "Hotel", new BigDecimal("150"), null, "tok-opt"),
                        new AccommodationOffer("Good Mid", "Boutique hotel", new BigDecimal("200"), "https://a.test", "tok-mid"),
                        new AccommodationOffer("Top Rated", "Boutique hotel", new BigDecimal("250"), "https://b.test", "tok-top")
                ));

        when(provider.details("tok-low", checkIn, checkOut, 2)).thenReturn(new AccommodationDetails(
                new BigDecimal("120"), "desc", "addr", new BigDecimal("3.8"), 50, List.of(), List.of(), List.of()));
        when(provider.details("tok-opt", checkIn, checkOut, 2)).thenReturn(new AccommodationDetails(
                new BigDecimal("150"), "desc", "addr", new BigDecimal("4.4"), 50, List.of(), List.of(),
                List.of(new BookingOption("Site", new BigDecimal("400"), "https://book.test"))));
        when(provider.details("tok-mid", checkIn, checkOut, 2)).thenReturn(new AccommodationDetails(
                new BigDecimal("200"), "desc", "addr", new BigDecimal("4.2"), 200, List.of("WiFi"), List.of(),
                List.of(new BookingOption("Direct", new BigDecimal("190"), "https://direct.test"))));
        when(provider.details("tok-top", checkIn, checkOut, 2)).thenReturn(new AccommodationDetails(
                new BigDecimal("250"), "desc", "addr", new BigDecimal("4.8"), 80, List.of("WiFi"), List.of(), List.of()));

        List<AccommodationOfferResponse> results = service.search(new AccommodationSearchRequest(
                "Cluj", "ro", checkIn, 3, new BigDecimal("300"), 2,
                types, AccommodationGuestRating.AT_LEAST_4_0, amenities,
                AccommodationSortOrder.HIGHEST_RATING));

        verify(provider).search(eq("Cluj-Napoca, Romania"), eq(checkIn), eq(checkOut), eq(2),
                eq(types), eq(AccommodationGuestRating.AT_LEAST_4_0), eq(amenities),
                eq(AccommodationSortOrder.HIGHEST_RATING));
        assertThat(results).extracting(AccommodationOfferResponse::name)
                .containsExactly("Top Rated", "Good Mid");
        assertThat(results.get(1).totalPrice()).isEqualByComparingTo("190");

        when(provider.search(any(), any(), any(), eq(2), any(), any(), any(),
                eq(AccommodationSortOrder.MOST_REVIEWED)))
                .thenReturn(List.of(
                        new AccommodationOffer("Good Mid", "Boutique hotel", new BigDecimal("200"), null, "tok-mid"),
                        new AccommodationOffer("Top Rated", "Boutique hotel", new BigDecimal("250"), null, "tok-top")
                ));

        List<AccommodationOfferResponse> byReviews = service.search(new AccommodationSearchRequest(
                "Cluj", "RO", checkIn, 3, new BigDecimal("300"), 2,
                null, null, null, AccommodationSortOrder.MOST_REVIEWED));
        assertThat(byReviews).extracting(AccommodationOfferResponse::name)
                .containsExactly("Good Mid", "Top Rated");
    }
}
