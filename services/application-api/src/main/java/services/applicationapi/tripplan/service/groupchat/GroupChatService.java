package services.applicationapi.tripplan.service.groupchat;

import services.applicationapi.tripplan.dto.GroupChatMediaPage;
import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.dto.*;

public interface GroupChatService {

    GroupChatMessageResponse send(UUID groupId, UUID userId, GroupChatMessageRequest request);

    default GroupChatMessageResponse sendImage(UUID groupId, UUID userId, UUID messageId,
                                               String caption, MultipartFile image) {
        return sendImage(groupId, userId, messageId, caption, image, null);
    }

    GroupChatMessageResponse sendImage(UUID groupId, UUID userId, UUID messageId,
                                       String caption, MultipartFile image, UUID replyToMessageId);

    GroupChatImageResponse imageUrl(UUID groupId, UUID userId, UUID messageId);

    default GroupChatMessageResponse sendVideo(UUID groupId, UUID userId, UUID messageId,
                                               String caption, MultipartFile video) {
        return sendVideo(groupId, userId, messageId, caption, video, null);
    }

    GroupChatMessageResponse sendVideo(UUID groupId, UUID userId, UUID messageId,
                                       String caption, MultipartFile video, UUID replyToMessageId);

    GroupChatVideoResponse videoUrl(UUID groupId, UUID userId, UUID messageId);

    GroupChatMessageResponse vote(UUID groupId, UUID userId, UUID messageId, GroupChatPollVoteRequest request);

    GroupChatMessageResponse closePoll(UUID groupId, UUID userId, UUID messageId);

    long eventCursor(UUID groupId, UUID userId);

    List<GroupChatEventResponse> events(UUID groupId, UUID userId, long afterEventSequence, Integer limit);

    List<GroupChatMessageResponse> messages(UUID groupId, UUID userId, Long afterSequence,
                                            Long beforeSequence, Integer limit);

    GroupChatMediaPage media(UUID groupId, UUID userId, String type, Long beforeSequence, Integer limit);

    GroupChatSocketTicket socketTicket(UUID groupId, UUID userId);

    GroupChatMessageResponse forward(UUID targetGroupId, UUID userId, ForwardGroupChatMessageRequest request);
}
