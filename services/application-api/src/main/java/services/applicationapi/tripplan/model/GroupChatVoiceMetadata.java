package services.applicationapi.tripplan.model;

/**
 * Public metadata for a group chat voice message.
 */
public record GroupChatVoiceMetadata(String contentType, int durationSeconds, long sizeBytes) {
}
