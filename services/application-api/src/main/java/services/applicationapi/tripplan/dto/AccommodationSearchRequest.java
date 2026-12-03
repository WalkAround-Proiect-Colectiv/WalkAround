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
import java.time.LocalDate;
import java.util.Set;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;

public record AccommodationSearchRequest(
        @NotBlank @Size(max = 100) String destinationCity,
        @NotBlank @Pattern(regexp = "(?i)[a-z]{2}") String countryCode,
        @NotNull LocalDate checkInDate,
        @NotNull @Min(1) @Max(365) Integer stayingNights,
        @NotNull @DecimalMin("0.01") @Digits(integer = 9, fraction = 2) BigDecimal budget,
        @Min(1) @Max(9) Integer adults,
        @Size(max = 13) Set<@NotNull AccommodationPropertyType> propertyTypes,
        AccommodationGuestRating minimumGuestRating,
        @Size(max = 19) Set<@NotNull AccommodationAmenity> amenities,
        AccommodationSortOrder sortOrder
) {
    public AccommodationSearchRequest {
        if (adults == null) adults = 1;
        if (sortOrder == null) sortOrder = AccommodationSortOrder.LOWEST_PRICE;
    }
}
