package services.routingservice.transit.provider;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitPoint;
import services.routingservice.transit.model.TransitMode;

/** Source of public transport journeys. Implement this to replace Transitous. */
public interface TransitProvider {
    /** Throws TransitUnavailableException when the source cannot answer. */
    List<TransitJourney> search(TransitPoint start, TransitPoint end, Set<TransitMode> modes, Instant departure);
}
