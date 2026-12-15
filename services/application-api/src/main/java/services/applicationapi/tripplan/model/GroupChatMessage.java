package services.applicationapi.tripplan.model;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.tripplan.dto.GroupChatLocationResponse;

public record GroupChatMessage(
        UUID id,
        UUID conversationId,
        long sequence,
        UUID senderId,
        String senderName,
        String body,
        String messageType,
        Instant createdAt,
        UUID replyToMessageId,
        GroupChatDocumentMetadata document,
        GroupChatLocationResponse location,
        boolean forwarded,
        GroupChatVoiceMetadata voice
) {
    public GroupChatMessage(UUID id, UUID conversationId, long sequence, UUID senderId,
                            String senderName, String body, String messageType, Instant createdAt,
                            UUID replyToMessageId) {
        this(id, conversationId, sequence, senderId, senderName, body, messageType, createdAt, replyToMessageId, null, null, false, null);
    }

    public GroupChatMessage(UUID id, UUID conversationId, long sequence, UUID senderId,
                            String senderName, String body, String messageType, Instant createdAt,
                            UUID replyToMessageId, GroupChatDocumentMetadata document) {
        this(id, conversationId, sequence, senderId, senderName, body, messageType, createdAt, replyToMessageId, document, null, false, null);
    }

    public GroupChatMessage(UUID id, UUID conversationId, long sequence, UUID senderId,
                            String senderName, String body, String messageType, Instant createdAt,
                            UUID replyToMessageId, GroupChatDocumentMetadata document,
                            GroupChatLocationResponse location) {
        this(id, conversationId, sequence, senderId, senderName, body, messageType, createdAt, replyToMessageId, document, location, false, null);
    }

    public GroupChatMessage(UUID id, UUID conversationId, long sequence, UUID senderId,
                            String senderName, String body, String messageType, Instant createdAt,
                            UUID replyToMessageId, GroupChatDocumentMetadata document,
                            GroupChatLocationResponse location, boolean forwarded) {
        this(id, conversationId, sequence, senderId, senderName, body, messageType, createdAt, replyToMessageId, document, location, forwarded, null);
    }
}
