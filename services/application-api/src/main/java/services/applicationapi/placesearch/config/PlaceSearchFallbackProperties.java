package services.applicationapi.placesearch.config;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Settings of the fallback place-search provider, used only when the main provider (Photon) fails.
 *
 * <p>Set {@code PLACE_SEARCH_FALLBACK_PROVIDER} to anything other than {@code nominatim} (for example
 * {@code none}) to disable the fallback.
 */
@ConfigurationProperties("app.place-search-fallback")
public record PlaceSearchFallbackProperties(
        @DefaultValue("nominatim") String provider,
        @DefaultValue("https://nominatim.openstreetmap.org") URI baseUrl,
        @DefaultValue("PT5S") Duration timeout,
        @DefaultValue("WalkAround/1.0 (place search fallback)") String userAgent
) {

    public PlaceSearchFallbackProperties {
        if (provider == null || provider.isBlank()) {
            throw new IllegalArgumentException("PLACE_SEARCH_FALLBACK_PROVIDER must be configured");
        }
        if (!"https".equalsIgnoreCase(baseUrl.getScheme())) {
            throw new IllegalArgumentException("Place search fallback provider URL must use HTTPS");
        }
        if (timeout.isNegative() || timeout.isZero()) {
            throw new IllegalArgumentException("Place search fallback timeout must be positive");
        }
        if (userAgent == null || userAgent.isBlank()) {
            throw new IllegalArgumentException("Place search fallback user agent must be configured");
        }
    }
}
