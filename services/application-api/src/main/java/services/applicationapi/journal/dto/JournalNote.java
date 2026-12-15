package services.applicationapi.journal.dto;

import java.time.Instant;
import java.util.UUID;

public record JournalNote(
        UUID id,
        UUID tripId,
        String title,
        String content,
        Instant createdAt,
        Instant updatedAt
) {}
