package services.routingservice.transit.dto;

import java.time.Instant;
import services.routingservice.transit.model.TransitMode;

/**
 * One part of a journey.
 *
 * @param mode      null when walking
 * @param line      line number, e.g. "9"; null when walking
 * @param color     line color as "#rrggbb", or null
 * @param fromName  stop name; null at the start of the journey
 * @param toName    stop name; null at the end of the journey
 * @param stopCount stops travelled, including the one where the passenger gets off; 0 when walking
 * @param geometry  encoded polyline
 * @param realTime  the times include live delays
 */
public record TransitLeg(TransitMode mode, String line, String headsign, String color,
                         String fromName, String toName, Instant departure, Instant arrival,
                         int durationSeconds, Integer distanceMeters, int stopCount,
                         String operatorName, String operatorUrl,
                         String geometry, int geometryPrecision, boolean realTime) {}
