package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import services.applicationapi.tripplan.model.GroupChatVoice;

/**
 * Persistence contract for group chat voice message attachments.
 */
public interface GroupChatVoiceRepository {
    Optional<GroupChatVoice> findByMessageId(UUID messageId);
    void insert(GroupChatVoice voice);
}
