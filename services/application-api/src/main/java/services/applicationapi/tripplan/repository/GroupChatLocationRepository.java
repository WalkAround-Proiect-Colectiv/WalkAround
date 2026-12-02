package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import services.applicationapi.tripplan.model.GroupChatLocation;

public interface GroupChatLocationRepository {
    Optional<GroupChatLocation> findByMessageId(UUID messageId);
    void insert(GroupChatLocation location);
}