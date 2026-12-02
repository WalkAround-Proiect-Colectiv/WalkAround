package services.applicationapi.recommendation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import services.applicationapi.recommendation.domain.TemperatureBand;
import services.applicationapi.recommendation.domain.TimeOfDay;
import services.applicationapi.recommendation.domain.WeatherBucket;
import services.applicationapi.recommendation.domain.WeatherContext;
import services.applicationapi.recommendation.dto.WeatherSnapshot;
import services.applicationapi.recommendation.service.WeatherClassificationServiceImpl;

class WeatherClassificationServiceTest {

    @Test
    void mapsWmoCodesAndTemperatureBands() {
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(0)).isEqualTo(WeatherBucket.CLEAR);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(2)).isEqualTo(WeatherBucket.CLOUDY);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(45)).isEqualTo(WeatherBucket.FOG);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(61)).isEqualTo(WeatherBucket.RAIN);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(73)).isEqualTo(WeatherBucket.SNOW);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(95)).isEqualTo(WeatherBucket.STORM);
        assertThat(WeatherClassificationServiceImpl.mapWmoCode(999)).isEqualTo(WeatherBucket.CLOUDY);

        assertThat(WeatherClassificationServiceImpl.mapTemperatureBand(9.9)).isEqualTo(TemperatureBand.COLD);
        assertThat(WeatherClassificationServiceImpl.mapTemperatureBand(10.0)).isEqualTo(TemperatureBand.MILD);
        assertThat(WeatherClassificationServiceImpl.mapTemperatureBand(26.0)).isEqualTo(TemperatureBand.MILD);
        assertThat(WeatherClassificationServiceImpl.mapTemperatureBand(26.1)).isEqualTo(TemperatureBand.HOT);
    }

    @Test
    void classifyHandlesNullDegradedApparentTempAndClockFallback() {
        Clock dayClock = Clock.fixed(Instant.parse("2026-12-01T12:00:00Z"), ZoneOffset.UTC);
        Clock nightClock = Clock.fixed(Instant.parse("2026-12-01T22:00:00Z"), ZoneOffset.UTC);

        var dayService = new WeatherClassificationServiceImpl(dayClock);
        var nightService = new WeatherClassificationServiceImpl(nightClock);

        WeatherContext missing = dayService.classify(null);
        assertThat(missing.degraded()).isTrue();
        assertThat(missing.weatherBucket()).isEqualTo(WeatherBucket.CLOUDY);
        assertThat(missing.temperatureBand()).isEqualTo(TemperatureBand.MILD);
        assertThat(missing.timeOfDay()).isEqualTo(TimeOfDay.DAY);

        WeatherContext nonFiniteTemp = nightService.classify(
                new WeatherSnapshot(0, Double.NaN, null, 0.0, 0, 5.0, null));
        assertThat(nonFiniteTemp.degraded()).isTrue();
        assertThat(nonFiniteTemp.weatherBucket()).isEqualTo(WeatherBucket.CLEAR);
        assertThat(nonFiniteTemp.timeOfDay()).isEqualTo(TimeOfDay.NIGHT);

        WeatherContext apparentHot = dayService.classify(
                new WeatherSnapshot(0, 22.0, 29.5, 0.0, 0, 5.0, false));
        assertThat(apparentHot.degraded()).isFalse();
        assertThat(apparentHot.temperatureBand()).isEqualTo(TemperatureBand.HOT);
        assertThat(apparentHot.timeOfDay()).isEqualTo(TimeOfDay.NIGHT);
    }
}
