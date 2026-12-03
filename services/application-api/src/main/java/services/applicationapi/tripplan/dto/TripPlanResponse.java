package services.applicationapi.tripplan.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;

public record TripPlanResponse(
        UUID id,
        UUID groupId,
        String title,
        String description,
        TransportMode transportMode,
        String originAirport,
        String departureCity,
        String departureCountryCode,
        String destinationCity,
        String countryCode,
        LocalDateTime departureFrom,
        LocalDateTime departureUntil,
        int stayingNights,
        int adults,
        TicketOption ticketOption,
        BigDecimal transportBudget,
        BigDecimal accommodationBudget,
        Set<AccommodationPropertyType> accommodationPropertyTypes,
        AccommodationGuestRating accommodationMinimumGuestRating,
        Set<AccommodationAmenity> accommodationAmenities,
        AccommodationSortOrder accommodationSortOrder,
        boolean current,
        Instant createdAt
) {
}
