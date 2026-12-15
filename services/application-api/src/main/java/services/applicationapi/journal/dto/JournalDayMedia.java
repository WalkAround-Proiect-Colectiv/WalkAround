package services.applicationapi.journal.dto;

import java.util.UUID;

public record JournalDayMedia(
        UUID id,
        String kind,
        String url,
        String thumbnailUrl,
        Integer durationSeconds,
        String contentType,
        Long sizeBytes
) {}
