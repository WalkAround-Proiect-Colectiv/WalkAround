package services.applicationapi.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.notifications.model.InboxNotification;
import services.applicationapi.notifications.model.NotificationDraft;
import services.applicationapi.notifications.model.NotificationPage;
import services.applicationapi.notifications.model.NotificationTarget;
import services.applicationapi.notifications.repository.NotificationInboxRepository;
import services.applicationapi.notifications.service.InvalidNotificationException;
import services.applicationapi.notifications.service.NotificationInboxService;
import services.applicationapi.notifications.service.NotificationNotFoundException;

class NotificationInboxServiceTest {
    private NotificationInboxRepository repository;
    private NotificationInboxService service;

    @BeforeEach
    void setup() {
        repository = mock(NotificationInboxRepository.class);
        service = new NotificationInboxService(repository);
    }

    @Test
    void publishValidatesDraftAndHandlesDuplicates() {
        UUID userId = UUID.randomUUID();
        NotificationDraft valid = new NotificationDraft(
                userId, "event_reminders", "evt-1", "EVENT_REMINDER",
                "Concert tonight", "Starts at 20:00",
                new NotificationTarget("event_details", Map.of("eventKey", "e1")));
        when(repository.insert(valid)).thenReturn(true, false);

        service.publish(valid);
        service.publish(valid);
        verify(repository, org.mockito.Mockito.times(2)).insert(valid);

        assertThatThrownBy(() -> service.publish(new NotificationDraft(
                userId, "bad source!", "evt-1", "EVENT_REMINDER", "Title", "Body", null)))
                .isInstanceOf(InvalidNotificationException.class);
        assertThatThrownBy(() -> service.publish(new NotificationDraft(
                userId, "events", "evt-1", "EVENT_REMINDER", "Bad\nTitle", "Body", null)))
                .isInstanceOf(InvalidNotificationException.class);
        assertThatThrownBy(() -> service.publish(new NotificationDraft(
                userId, "events", "evt-1", "EVENT_REMINDER", "Title", "Body",
                new NotificationTarget("target", Map.of("1invalid", "val")))))
                .isInstanceOf(InvalidNotificationException.class);
    }

    @Test
    void listPaginatesAndValidatesLimit() {
        UUID userId = UUID.randomUUID();
        assertThatThrownBy(() -> service.list(userId, null, 0))
                .isInstanceOf(InvalidNotificationException.class);
        assertThatThrownBy(() -> service.list(userId, null, 51))
                .isInstanceOf(InvalidNotificationException.class);

        UUID id1 = UUID.randomUUID();
        UUID id2 = UUID.randomUUID();
        UUID id3 = UUID.randomUUID();
        InboxNotification n1 = new InboxNotification(id1, "CAT", "T1", "B1", null, Instant.now(), null);
        InboxNotification n2 = new InboxNotification(id2, "CAT", "T2", "B2", null, Instant.now(), null);
        InboxNotification n3 = new InboxNotification(id3, "CAT", "T3", "B3", null, Instant.now(), null);

        when(repository.findPage(userId, null, 3)).thenReturn(List.of(n1, n2, n3));
        NotificationPage page1 = service.list(userId, null, 2);
        assertThat(page1.items()).containsExactly(n1, n2);
        assertThat(page1.nextCursor()).isEqualTo(id2);

        when(repository.findPage(userId, id2, 3)).thenReturn(List.of(n3));
        NotificationPage page2 = service.list(userId, id2, 2);
        assertThat(page2.items()).containsExactly(n3);
        assertThat(page2.nextCursor()).isNull();
    }

    @Test
    void getMarkReadUnreadCountAndDelete() {
        UUID userId = UUID.randomUUID();
        UUID missing = UUID.randomUUID();
        UUID existing = UUID.randomUUID();

        when(repository.findById(userId, missing)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(userId, missing))
                .isInstanceOf(NotificationNotFoundException.class);

        when(repository.markRead(userId, missing)).thenReturn(false);
        assertThatThrownBy(() -> service.markRead(userId, missing))
                .isInstanceOf(NotificationNotFoundException.class);

        when(repository.markRead(userId, existing)).thenReturn(true);
        service.markRead(userId, existing);

        when(repository.countUnread(userId)).thenReturn(4L);
        assertThat(service.unreadCount(userId)).isEqualTo(4L);

        when(repository.delete(userId, existing)).thenReturn(true);
        service.delete(userId, existing);
        verify(repository).delete(userId, existing);
    }
}
