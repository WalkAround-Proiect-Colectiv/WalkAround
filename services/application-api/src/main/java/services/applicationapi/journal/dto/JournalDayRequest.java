package services.applicationapi.journal.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record JournalDayRequest(
        UUID requestId,
        @NotBlank @Size(max = 120) String title,
        @Size(max = 65536) String description,
        LocalDateTime occurredAt,
        @Size(max = 200) String locationName,
        @Size(max = 500) String locationDetail,
        Double latitude,
        Double longitude,
        List<String> tags
) {}
