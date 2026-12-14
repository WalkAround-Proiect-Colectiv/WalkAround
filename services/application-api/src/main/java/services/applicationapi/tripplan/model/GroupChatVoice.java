package services.applicationapi.tripplan.model;

import java.util.UUID;

/**
 * Persisted voice message attachment referencing the private audio file in object storage.
 */
public record GroupChatVoice(
        UUID messageId,
        String fileId,
        String filePath,
        String contentSha256,
        GroupChatVoiceMetadata metadata
) {
}
