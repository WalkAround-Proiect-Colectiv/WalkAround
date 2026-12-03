package services.applicationapi.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.recommendation.config.RecommendationProperties;
import services.applicationapi.recommendation.domain.ActivityCategoryRule;
import services.applicationapi.recommendation.domain.PoiCandidate;
import services.applicationapi.recommendation.domain.TemperatureBand;
import services.applicationapi.recommendation.domain.TimeOfDay;
import services.applicationapi.recommendation.domain.WeatherBucket;
import services.applicationapi.recommendation.dto.RecommendationMapper;
import services.applicationapi.recommendation.dto.RecommendationRequest;
import services.applicationapi.recommendation.dto.RecommendationResponseDto;
import services.applicationapi.recommendation.dto.WeatherSnapshot;
import services.applicationapi.recommendation.exception.InvalidRecommendationRequestException;
import services.applicationapi.recommendation.service.ActivityRecommendationServiceImpl;
import services.applicationapi.recommendation.service.ActivityRuleService;
import services.applicationapi.recommendation.service.PoiLookupService;
import services.applicationapi.recommendation.service.WeatherClassificationServiceImpl;
import services.applicationapi.recommendation.service.WeatherProvider;
import services.applicationapi.recommendation.service.WeatherProvider.WeatherFetchResult;

class ActivityRecommendationServiceTest {
    private WeatherProvider weatherProvider;
    private ActivityRuleService ruleService;
    private PoiLookupService poiLookup;
    private ActivityRecommendationServiceImpl service;

    @BeforeEach
    void setup() {
        weatherProvider = mock(WeatherProvider.class);
        ruleService = mock(ActivityRuleService.class);
        poiLookup = mock(PoiLookupService.class);
        RecommendationProperties properties = new RecommendationProperties(
                2000, 5000, 15, 50, Duration.ofMinutes(15), null, null, null, null, null);
        service = new ActivityRecommendationServiceImpl(
                weatherProvider,
                new WeatherClassificationServiceImpl(Clock.fixed(Instant.parse("2026-12-01T12:00:00Z"), ZoneOffset.UTC)),
                ruleService,
                poiLookup,
                new RecommendationMapper(),
                properties,
                Clock.fixed(Instant.parse("2026-12-01T12:00:00Z"), ZoneOffset.UTC));
    }

    @Test
    void ranksCandidatesByRuleWeightAndDistanceAndValidatesRadius() {
        when(weatherProvider.fetchWeather(46.77, 23.59)).thenReturn(new WeatherFetchResult(
                new WeatherSnapshot(0, 20.0, 20.0, 0.0, 0, 5.0, true), false));

        ActivityCategoryRule parkRule = new ActivityCategoryRule(
                "PARK", "Parks", "tree", false, 90, "poi:park",
                WeatherBucket.CLEAR, TemperatureBand.MILD, TimeOfDay.DAY);
        ActivityCategoryRule cafeRule = new ActivityCategoryRule(
                "CAFE", "Cafes", "coffee", true, 60, "poi:cafe",
                WeatherBucket.CLEAR, TemperatureBand.MILD, TimeOfDay.DAY);
        when(ruleService.getRulesForWeather(any())).thenReturn(List.of(parkRule, cafeRule));

        PoiCandidate cafe = new PoiCandidate("1", "Espresso Bar", "poi", "cafe", 46.771, 23.591, 100.0);
        PoiCandidate park = new PoiCandidate("2", "Central Park", "poi", "park", 46.772, 23.592, 200.0);
        when(poiLookup.findNearbyPois(eq(46.77), eq(23.59), eq(4000), eq(15), any()))
                .thenReturn(List.of(cafe, park));

        RecommendationResponseDto response = service.getRecommendations(new RecommendationRequest(46.77, 23.59, 4000));

        verify(poiLookup).findNearbyPois(eq(46.77), eq(23.59), eq(4000), eq(15), any());
        assertThat(response.degraded()).isFalse();
        assertThat(response.recommendations()).hasSize(2);
        assertThat(response.recommendations().get(0).name()).isEqualTo("Espresso Bar");
        assertThat(response.recommendations().get(1).name()).isEqualTo("Central Park");

        assertThatThrownBy(() -> service.getRecommendations(new RecommendationRequest(46.77, 23.59, 99999)))
                .isInstanceOf(InvalidRecommendationRequestException.class);
    }

    @Test
    void filtersOutOutdoorRulesAndCandidatesDuringStorm() {
        when(weatherProvider.fetchWeather(46.77, 23.59)).thenReturn(new WeatherFetchResult(
                new WeatherSnapshot(95, 15.0, 14.0, 10.0, 90, 40.0, true), false));

        ActivityCategoryRule outdoor = new ActivityCategoryRule(
                "PARK", "Parks", "tree", false, 95, "poi:park",
                WeatherBucket.STORM, TemperatureBand.MILD, TimeOfDay.DAY);
        ActivityCategoryRule indoor = new ActivityCategoryRule(
                "MUSEUM", "Museums", "museum", true, 80, "poi:museum",
                WeatherBucket.STORM, TemperatureBand.MILD, TimeOfDay.DAY);
        when(ruleService.getRulesForWeather(any())).thenReturn(List.of(outdoor, indoor));

        PoiCandidate park = new PoiCandidate("1", "Central Park", "poi", "park", 46.771, 23.591, 50.0);
        PoiCandidate museum = new PoiCandidate("2", "Art Museum", "poi", "museum", 46.772, 23.592, 150.0);
        when(poiLookup.findNearbyPois(eq(46.77), eq(23.59), eq(2000), eq(15), any()))
                .thenReturn(List.of(park, museum));

        RecommendationResponseDto response = service.getRecommendations(new RecommendationRequest(46.77, 23.59, null));
        assertThat(response.recommendations()).hasSize(1);
        assertThat(response.recommendations().get(0).name()).isEqualTo("Art Museum");
    }

    @Test
    void marksResponseDegradedWhenWeatherIsStaleOrMissingAndRejectsInvalidCoordinates() {
        when(weatherProvider.fetchWeather(46.77, 23.59)).thenReturn(new WeatherFetchResult(
                new WeatherSnapshot(0, 18.0, 18.0, 0.0, 0, 5.0, true), true));
        when(ruleService.getRulesForWeather(any())).thenReturn(List.of());
        when(poiLookup.findNearbyPois(eq(46.77), eq(23.59), eq(2000), eq(15), any())).thenReturn(List.of());

        RecommendationResponseDto degraded = service.getRecommendations(new RecommendationRequest(46.77, 23.59, null));
        assertThat(degraded.degraded()).isTrue();

        assertThatThrownBy(() -> service.getRecommendations(new RecommendationRequest(95.0, 23.59, null)))
                .isInstanceOf(InvalidRecommendationRequestException.class);
        assertThatThrownBy(() -> service.getRecommendations(new RecommendationRequest(46.77, 200.0, null)))
                .isInstanceOf(InvalidRecommendationRequestException.class);
    }
}
