package services.routingservice.transit.dto;

import java.time.Instant;
import java.util.List;

public record TransitJourney(Instant departure, Instant arrival, int durationSeconds, int transfers,
                             List<TransitLeg> legs) {}
