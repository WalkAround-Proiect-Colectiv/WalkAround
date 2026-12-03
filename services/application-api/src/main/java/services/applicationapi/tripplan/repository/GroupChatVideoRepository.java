package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import services.applicationapi.tripplan.model.GroupChatVideo;

public interface GroupChatVideoRepository
{
    Optional<GroupChatVideo> findByMessageId(UUID messageId);
    void insert(GroupChatVideo video);
}