package services.routingservice.transit.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** A point inside the Romania coverage rectangle used by the map. */
public record TransitPoint(
        @NotNull @DecimalMin("43.4") @DecimalMax("48.5") Double lat,
        @NotNull @DecimalMin("19.5") @DecimalMax("30.0") Double lng
) {}
