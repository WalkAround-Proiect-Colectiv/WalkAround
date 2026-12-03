package services.applicationapi.events.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Marks an event as interested and synchronizes it with the calendar. */
public record InterestRequest(
        @NotBlank @Size(max = 200) String localityKey,
        @NotBlank @Size(max = 64) String eventKey
) {
}
