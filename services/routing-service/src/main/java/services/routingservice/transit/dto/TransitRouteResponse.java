package services.routingservice.transit.dto;

import java.util.List;

/**
 * @param journeys       at most three journeys; empty when none was found
 * @param holidayWarning a journey runs on a public holiday, when operators may use another timetable
 */
public record TransitRouteResponse(List<TransitJourney> journeys, boolean holidayWarning) {}
