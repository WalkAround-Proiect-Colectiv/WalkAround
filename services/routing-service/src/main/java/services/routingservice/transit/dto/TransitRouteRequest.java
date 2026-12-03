package services.routingservice.transit.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.Set;
import services.routingservice.transit.model.TransitMode;

public record TransitRouteRequest(
        @NotNull @Valid TransitPoint start,
        @NotNull @Valid TransitPoint end,
        @NotEmpty Set<@NotNull TransitMode> modes
) {}
