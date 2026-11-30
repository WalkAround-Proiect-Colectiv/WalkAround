package services.applicationapi.tripplan.service.groupchat;

import java.util.UUID;
import services.applicationapi.tripplan.dto.GroupChatLocationRequest;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;

public interface GroupChatLocationService {
    GroupChatMessageResponse sendLocation(UUID groupId, UUID userId, UUID messageId,
                                          String body, GroupChatLocationRequest location,
                                          UUID replyToMessageId);
}