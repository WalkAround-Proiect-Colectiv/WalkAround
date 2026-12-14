package services.applicationapi.tripplan.service.groupchat;

import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;

/**
 * Sends and serves group chat voice messages; every operation requires current group membership.
 */
public interface GroupChatVoiceService {

    /**
     * Validates, uploads, and persists a voice message for the given trip group.
     */
    GroupChatMessageResponse send(UUID groupId, UUID userId, UUID messageId,
                                  MultipartFile audio, Integer durationSeconds, UUID replyToMessageId);

    /**
     * Issues a short-lived signed playback URL for a voice message in the given group.
     */
    PlaybackLink playbackLink(UUID groupId, UUID userId, UUID messageId);

    record PlaybackLink(String url) {
    }
}
