package services.applicationapi.tripplan.dto;

import services.applicationapi.tripplan.model.GroupChatDocumentMetadata;
import services.applicationapi.tripplan.model.GroupChatVoiceMetadata;
import java.time.Instant;
import java.util.UUID;
import services.applicationapi.tripplan.model.GroupChatMessage;

public record GroupChatMessageResponse(
        UUID id,
        UUID conversationId,
        long sequence,
        UUID senderId,
        String senderName,
        String body,
        Instant createdAt,
        String messageType,
        GroupChatPollResponse poll,
        GroupChatImageResponse image,
        GroupChatVideoResponse video,
        GroupChatLocationResponse location,
        GroupChatReplyResponse replyTo,
        GroupChatDocumentMetadata document,
        boolean forwarded,
        GroupChatVoiceMetadata voice
) {
    public GroupChatMessageResponse(
            UUID id, UUID conversationId, long sequence, UUID senderId,
            String senderName, String body, Instant createdAt, String messageType,
            GroupChatPollResponse poll, GroupChatImageResponse image,
            GroupChatVideoResponse video, GroupChatLocationResponse location,
            GroupChatReplyResponse replyTo, GroupChatDocumentMetadata document) {
        this(id, conversationId, sequence, senderId, senderName, body, createdAt, messageType,
                poll, image, video, location, replyTo, document, false, null);
    }

    public GroupChatMessageResponse(
            UUID id, UUID conversationId, long sequence, UUID senderId,
            String senderName, String body, Instant createdAt, String messageType,
            GroupChatPollResponse poll, GroupChatImageResponse image,
            GroupChatVideoResponse video, GroupChatLocationResponse location,
            GroupChatReplyResponse replyTo, GroupChatDocumentMetadata document,
            boolean forwarded) {
        this(id, conversationId, sequence, senderId, senderName, body, createdAt, messageType,
                poll, image, video, location, replyTo, document, forwarded, null);
    }

    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image) {
        return from(message, poll, image, null, null, null);
    }

    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image, GroupChatVideoResponse video) {
        return from(message, poll, image, video, null, null);
    }

    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image, GroupChatReplyResponse replyTo) {
        return from(message, poll, image, null, null, replyTo);
    }

    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image, GroupChatVideoResponse video,
                                                GroupChatReplyResponse replyTo) {
        return from(message, poll, image, video, null, replyTo);
    }

    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image, GroupChatVideoResponse video,
                                                GroupChatLocationResponse location,
                                                GroupChatReplyResponse replyTo) {
        return new GroupChatMessageResponse(
                message.id(), message.conversationId(), message.sequence(), message.senderId(),
                message.senderName(), message.body(), message.createdAt(), message.messageType(),
                poll, image, video, location, replyTo, message.document(), message.forwarded(),
                message.voice());
    }
}