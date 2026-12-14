package services.applicationapi.placesearch.service;

import java.util.List;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import services.applicationapi.placesearch.dto.PlaceSearchResult;

/**
 * Place search with automatic failover.
 *
 * <p>Every call goes to the main provider (Photon) first. If it fails in any way (timeout, connection error,
 * HTTP error, malformed response), the same call is repeated once on the fallback provider. A successful but
 * empty answer is not an error and is returned as is. Invalid input ({@link InvalidPlaceSearchException}) is a
 * client mistake, so it is never retried. If the fallback fails too, its exception is thrown with the main
 * provider's failure attached as suppressed.
 *
 * <p>Registered as the primary {@link PlaceSearchProvider}, so every feature that injects the interface
 * (map search, reverse geocoding, event coordinates) gets the failover without any change.
 */
public class FallbackPlaceSearchProvider implements PlaceSearchProvider {

    private static final Logger log = LoggerFactory.getLogger(FallbackPlaceSearchProvider.class);

    private final PlaceSearchProvider primary;
    private final PlaceSearchProvider fallback;

    /** @param fallback may be {@code null} when the fallback is disabled; then only the main provider is used */
    public FallbackPlaceSearchProvider(PlaceSearchProvider primary, PlaceSearchProvider fallback) {
        this.primary = primary;
        this.fallback = fallback;
    }

    @Override
    public List<PlaceSearchResult> search(String query, double latitude, double longitude, int zoom, int limit) {
        return withFallback("search", provider -> provider.search(query, latitude, longitude, zoom, limit));
    }

    @Override
    public PlaceSearchResult reverse(double latitude, double longitude) {
        return withFallback("reverse lookup", provider -> provider.reverse(latitude, longitude));
    }

    private <T> T withFallback(String operation, Function<PlaceSearchProvider, T> call) {
        try {
            return call.apply(primary);
        } catch (InvalidPlaceSearchException exception) {
            throw exception;
        } catch (RuntimeException primaryFailure) {
            if (fallback == null) {
                throw primaryFailure;
            }
            log.warn("Main place {} failed ({}); using the fallback provider",
                    operation, primaryFailure.getClass().getSimpleName());
            try {
                return call.apply(fallback);
            } catch (RuntimeException fallbackFailure) {
                fallbackFailure.addSuppressed(primaryFailure);
                throw fallbackFailure;
            }
        }
    }
}
