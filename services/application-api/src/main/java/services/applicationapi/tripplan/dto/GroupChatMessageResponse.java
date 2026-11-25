package services.applicationapi.tripplan.dto;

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
        GroupChatVideoResponse video
) {
    public static GroupChatMessageResponse from(GroupChatMessage message, GroupChatPollResponse poll,
                                                GroupChatImageResponse image, GroupChatVideoResponse video) {
        return new GroupChatMessageResponse(
                message.id(), message.conversationId(), message.sequence(), message.senderId(),
                message.senderName(), message.body(), message.createdAt(), message.messageType(), poll, image, video);
    }
}
