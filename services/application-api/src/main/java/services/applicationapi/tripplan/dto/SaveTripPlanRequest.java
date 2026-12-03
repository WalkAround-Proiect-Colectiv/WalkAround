package services.applicationapi.tripplan.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;

public record SaveTripPlanRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 2000) String description,
        @NotNull TransportMode transportMode,
        @Pattern(regexp = "(?i)[a-z]{3}") String originAirport,
        @NotBlank @Size(max = 100) String departureCity,
        @NotBlank @Pattern(regexp = "(?i)[a-z]{2}") String departureCountryCode,
        @NotBlank @Size(max = 100) String destinationCity,
        @NotBlank @Pattern(regexp = "(?i)[a-z]{2}") String countryCode,
        @NotNull LocalDateTime departureFrom,
        @NotNull LocalDateTime departureUntil,
        @NotNull @Min(1) @Max(365) Integer stayingNights,
        @NotNull TicketOption ticketOption,
        @NotNull @DecimalMin("0.01") @Digits(integer = 9, fraction = 2) BigDecimal transportBudget,
        @NotNull @DecimalMin("0.01") @Digits(integer = 9, fraction = 2) BigDecimal accommodationBudget,
        @Min(1) @Max(9) Integer adults,
        @Size(max = 13) Set<@NotNull AccommodationPropertyType> accommodationPropertyTypes,
        AccommodationGuestRating accommodationMinimumGuestRating,
        @Size(max = 19) Set<@NotNull AccommodationAmenity> accommodationAmenities,
        AccommodationSortOrder accommodationSortOrder
) {
    public SaveTripPlanRequest {
        if (adults == null) adults = 1;
        if (accommodationSortOrder == null) accommodationSortOrder = AccommodationSortOrder.LOWEST_PRICE;
    }
}
