package services.applicationapi.placesearch.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import services.applicationapi.placesearch.config.PlaceSearchConfiguration;

/** Checks which {@link PlaceSearchProvider} features receive when they inject the interface. */
class PlaceSearchProviderWiringTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PlaceSearchConfiguration.class,
                    PhotonPlaceSearchProvider.class, NominatimPlaceSearchProvider.class);

    @Test
    void injectingTheInterfaceGivesTheFailoverProvider() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context.getBean(PlaceSearchProvider.class)).isInstanceOf(FallbackPlaceSearchProvider.class);
            assertThat(context).hasSingleBean(NominatimPlaceSearchProvider.class);
        });
    }

    @Test
    void theFallbackCanBeDisabled() {
        runner.withPropertyValues("app.place-search-fallback.provider=none").run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context.getBean(PlaceSearchProvider.class)).isInstanceOf(FallbackPlaceSearchProvider.class);
            assertThat(context).doesNotHaveBean(NominatimPlaceSearchProvider.class);
        });
    }
}
