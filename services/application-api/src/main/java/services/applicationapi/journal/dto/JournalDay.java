package services.applicationapi.journal.dto;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record JournalDay(
        UUID id,
        UUID tripId,
        String title,
        String description,
        LocalDateTime occurredAt,
        String locationName,
        String locationDetail,
        Double latitude,
        Double longitude,
        Instant createdAt,
        String coverImageUrl,
        String coverThumbnailUrl,
        List<JournalDayMedia> media,
        List<String> tags
) {}
