package services.applicationapi.notifications.service;

import java.util.UUID;
import services.applicationapi.notifications.model.NotificationPage;
import services.applicationapi.notifications.model.InboxNotification;

public interface NotificationInboxReader {

    NotificationPage list(UUID userId, UUID before, int limit);

    InboxNotification get(UUID userId, UUID notificationId);

    long unreadCount(UUID userId);

    void markRead(UUID userId, UUID notificationId);

    void delete(UUID userId, UUID notificationId);
}
