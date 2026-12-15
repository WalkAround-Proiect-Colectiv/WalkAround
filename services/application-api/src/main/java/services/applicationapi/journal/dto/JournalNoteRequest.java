package services.applicationapi.journal.dto;

import java.util.UUID;

public record JournalNoteRequest(
        UUID requestId,
        String title,
        String content
) {}
