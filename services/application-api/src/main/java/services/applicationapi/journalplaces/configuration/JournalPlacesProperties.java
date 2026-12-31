package services.applicationapi.journalplaces.configuration;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Settings of the places section in journal trips.
 *
 * @param photonUrl  Photon server used for the text search
 * @param timeout    connect and read timeout of one Photon call
 * @param maxResults places returned by one search
 * @param maxPerTrip places that can be saved in one trip
 */
@ConfigurationProperties("app.journal-places")
public record JournalPlacesProperties(
        @DefaultValue("https://photon.komoot.io") URI photonUrl,
        @DefaultValue("PT5S") Duration timeout,
        @DefaultValue("10") int maxResults,
        @DefaultValue("50") int maxPerTrip
) {

    public JournalPlacesProperties {
        if (!"https".equalsIgnoreCase(photonUrl.getScheme())) {
            throw new IllegalArgumentException("JOURNAL_PLACES_PHOTON_URL must use HTTPS");
        }
        if (timeout.isNegative() || timeout.isZero()) {
            throw new IllegalArgumentException("JOURNAL_PLACES_TIMEOUT must be positive");
        }
        if (maxResults < 1 || maxResults > 20) {
            throw new IllegalArgumentException("JOURNAL_PLACES_MAX_RESULTS must be between 1 and 20");
        }
        if (maxPerTrip < 1) {
            throw new IllegalArgumentException("JOURNAL_PLACES_MAX_PER_TRIP must be positive");
        }
    }
}
