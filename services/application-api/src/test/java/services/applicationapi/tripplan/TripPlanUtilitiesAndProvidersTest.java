package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.applicationapi.country.model.Country;
import services.applicationapi.country.repository.CountryRepository;
import services.applicationapi.emergencynumber.model.EmergencyNumber;
import services.applicationapi.emergencynumber.repository.EmergencyNumberRepository;
import services.applicationapi.tripplan.dto.CountryHotlineResponse;
import services.applicationapi.tripplan.service.exceptions.InvalidCountryHotlineRequestException;
import services.applicationapi.tripplan.service.exceptions.TrainSearchUnavailableException;
import services.applicationapi.tripplan.service.hotlines.CountryHotlineServiceImpl;
import services.applicationapi.tripplan.service.trainsearch.FrankfurterExchangeRateProvider;
import services.applicationapi.tripplan.service.utils.CityNameNormalizer;

class TripPlanUtilitiesAndProvidersTest {

    @Test
    void cityNameNormalizerHandlesDiacriticsSuffixesAndUmlauts() {
        assertThat(CityNameNormalizer.toLookupName("  Cluj   Napoca  ")).isEqualTo("Cluj Napoca");
        assertThat(CityNameNormalizer.toExactKey("Cluj-Napoca (RO) / Klausenburg")).isEqualTo("cluj-napoca");
        assertThat(CityNameNormalizer.toExactKey("Brașov (RO)")).isEqualTo("brașov");
        assertThat(CityNameNormalizer.toComparisonKeys("München (DE)"))
                .containsExactlyInAnyOrder("munchen", "muenchen");
        assertThat(CityNameNormalizer.toComparisonKeys("Cluj-Napoca"))
                .containsExactly("cluj napoca");
    }

    @Test
    void countryHotlineServiceValidatesCodeAndGroupsNumbers() {
        CountryRepository countries = mock(CountryRepository.class);
        EmergencyNumberRepository numbers = mock(EmergencyNumberRepository.class);
        CountryHotlineServiceImpl service = new CountryHotlineServiceImpl(countries, numbers);

        assertThatThrownBy(() -> service.get(null)).isInstanceOf(InvalidCountryHotlineRequestException.class);
        assertThatThrownBy(() -> service.get("ROU")).isInstanceOf(InvalidCountryHotlineRequestException.class);

        when(countries.findByCode("XX")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get("xx")).isInstanceOf(InvalidCountryHotlineRequestException.class);

        when(countries.findByCode("RO")).thenReturn(Optional.of(mock(Country.class)));
        EmergencyNumber row1 = mock(EmergencyNumber.class);
        when(row1.getSourceRecordId()).thenReturn("rec-1");
        when(row1.getName()).thenReturn("Emergency");
        when(row1.getNumber()).thenReturn("112");
        when(row1.getNumberType()).thenReturn("ALL");
        when(row1.isGeneralEmergency()).thenReturn(true);

        EmergencyNumber row2 = mock(EmergencyNumber.class);
        when(row2.getSourceRecordId()).thenReturn("rec-1");
        when(row2.getNumber()).thenReturn("112");
        when(row2.getNumberType()).thenReturn("DISPATCH");
        when(row2.isGeneralEmergency()).thenReturn(false);

        when(numbers.findByCountryCode("RO")).thenReturn(List.of(row1, row2));

        CountryHotlineResponse response = service.get("ro");
        assertThat(response.countryCode()).isEqualTo("RO");
        assertThat(response.hotlines()).hasSize(1);
        assertThat(response.hotlines().get(0).numbers()).hasSize(2);
        assertThat(response.hotlines().get(0).generalEmergency()).isTrue();
    }

    @Test
    void frankfurterProviderValidatesCurrenciesParsesRateAndMapsErrors() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://frankfurter.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        FrankfurterExchangeRateProvider provider = new FrankfurterExchangeRateProvider(builder.build());

        assertThatThrownBy(() -> provider.rate("ro", "EUR")).isInstanceOf(IllegalArgumentException.class);

        server.expect(requestTo("https://frankfurter.test/v2/rate/RON/EUR"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"base\":\"RON\",\"quote\":\"EUR\",\"rate\":0.20}", MediaType.APPLICATION_JSON));
        assertThat(provider.rate("RON", "EUR")).isEqualByComparingTo(new BigDecimal("0.20"));

        server.reset();
        server.expect(requestTo("https://frankfurter.test/v2/rate/RON/EUR"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"base\":\"RON\",\"quote\":\"EUR\",\"rate\":0}", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> provider.rate("RON", "EUR")).isInstanceOf(TrainSearchUnavailableException.class);

        server.reset();
        server.expect(requestTo("https://frankfurter.test/v2/rate/RON/EUR"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withServerError());
        assertThatThrownBy(() -> provider.rate("RON", "EUR")).isInstanceOf(TrainSearchUnavailableException.class);
    }
}
