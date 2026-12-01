package services.applicationapi.calendar;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.calendar.dto.CalendarActivityResponse;
import services.applicationapi.calendar.dto.CalendarReminderSettings;
import services.applicationapi.calendar.dto.CreateCalendarActivityRequest;
import services.applicationapi.calendar.model.CalendarActivity;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.repository.CalendarActivityRepository;
import services.applicationapi.calendar.repository.CalendarChangeOutboxRepository;
import services.applicationapi.calendar.repository.CalendarSyncedActivityRepository;
import services.applicationapi.calendar.service.CalendarActivityNotFoundException;
import services.applicationapi.calendar.service.CalendarActivityServiceImpl;
import services.applicationapi.calendar.service.CalendarReminderScheduler;
import services.applicationapi.calendar.service.InvalidCalendarActivityException;

class CalendarActivityServiceTest {
    private CalendarActivityRepository repository;
    private CalendarSyncedActivityRepository syncedRepository;
    private CalendarChangeOutboxRepository changes;
    private CalendarReminderScheduler reminderScheduler;
    private CalendarActivityServiceImpl service;

    @BeforeEach
    void setup() {
        repository = mock(CalendarActivityRepository.class);
        syncedRepository = mock(CalendarSyncedActivityRepository.class);
        changes = mock(CalendarChangeOutboxRepository.class);
        reminderScheduler = mock(CalendarReminderScheduler.class);
        service = new CalendarActivityServiceImpl(repository, syncedRepository, changes, reminderScheduler);
    }

    @Test
    void createValidatesInputPersistsSynchronizesRemindersAndAppendsOutbox() {
        UUID userId = UUID.randomUUID();
        Instant start = Instant.parse("2026-12-10T10:00:00Z");
        Instant end = Instant.parse("2026-12-10T12:00:00Z");

        CalendarActivityResponse created = service.create(userId, new CreateCalendarActivityRequest(
                "  Morning Walk  ", "Park loop", start, end, new CalendarReminderSettings(true, false)));

        assertThat(created.title()).isEqualTo("Morning Walk");
        assertThat(created.description()).isEqualTo("Park loop");
        assertThat(created.reminders().inApp()).isTrue();
        assertThat(created.reminders().email()).isFalse();
        verify(repository).insert(any());
        verify(reminderScheduler).synchronize(any(), eq(true), eq(false));
        verify(changes).append(userId);

        assertThatThrownBy(() -> service.create(userId, new CreateCalendarActivityRequest(
                " ", null, start, end, new CalendarReminderSettings(true, false))))
                .isInstanceOf(InvalidCalendarActivityException.class);
        assertThatThrownBy(() -> service.create(userId, new CreateCalendarActivityRequest(
                "Bad range", null, end, start, new CalendarReminderSettings(true, false))))
                .isInstanceOf(InvalidCalendarActivityException.class);
        assertThatThrownBy(() -> service.create(userId, new CreateCalendarActivityRequest(
                "Too long", null, start, start.plus(370, ChronoUnit.DAYS), new CalendarReminderSettings(true, false))))
                .isInstanceOf(InvalidCalendarActivityException.class);
        assertThatThrownBy(() -> service.create(userId, new CreateCalendarActivityRequest(
                "Null flags", null, start, end, new CalendarReminderSettings(null, false))))
                .isInstanceOf(InvalidCalendarActivityException.class);
    }

    @Test
    void listMergesManualAndSyncedActivitiesSortedByStartAndValidatesRange() {
        UUID userId = UUID.randomUUID();
        Instant from = Instant.parse("2026-12-01T00:00:00Z");
        Instant until = Instant.parse("2026-12-31T00:00:00Z");

        CalendarActivity manual = new CalendarActivity(
                UUID.randomUUID(), userId, "Manual", null,
                Instant.parse("2026-12-15T10:00:00Z"), Instant.parse("2026-12-15T11:00:00Z"), true, false);
        CalendarSyncedActivity synced = new CalendarSyncedActivity(
                UUID.randomUUID(), userId, "event", "evt-1", "Synced", null, "Cluj",
                Instant.parse("2026-12-10T18:00:00Z"), Instant.parse("2026-12-10T20:00:00Z"), false, true, true);

        when(repository.findOverlapping(userId, from, until)).thenReturn(List.of(manual));
        when(syncedRepository.findOverlapping(userId, from, until)).thenReturn(List.of(synced));

        List<CalendarActivityResponse> items = service.list(userId, from, until);
        assertThat(items).hasSize(2);
        assertThat(items.get(0).title()).isEqualTo("Synced");
        assertThat(items.get(1).title()).isEqualTo("Manual");

        assertThatThrownBy(() -> service.list(userId, until, from))
                .isInstanceOf(InvalidCalendarActivityException.class);
        assertThatThrownBy(() -> service.list(userId, from, from.plus(400, ChronoUnit.DAYS)))
                .isInstanceOf(InvalidCalendarActivityException.class);
    }

    @Test
    void updateRemindersUpdatesManualOrSyncedAndThrowsNotFoundWhenMissing() {
        UUID userId = UUID.randomUUID();
        UUID manualId = UUID.randomUUID();
        UUID syncedId = UUID.randomUUID();
        UUID missingId = UUID.randomUUID();
        CalendarReminderSettings settings = new CalendarReminderSettings(false, true);

        CalendarActivity manual = new CalendarActivity(
                manualId, userId, "Manual", null,
                Instant.parse("2026-12-10T10:00:00Z"), Instant.parse("2026-12-10T11:00:00Z"), false, true);
        when(repository.updateReminders(userId, manualId, false, true)).thenReturn(Optional.of(manual));

        CalendarActivityResponse updatedManual = service.updateReminders(userId, manualId, settings);
        assertThat(updatedManual.reminders().email()).isTrue();
        verify(reminderScheduler).synchronize(any(), eq(false), eq(true));
        verify(changes).append(userId);

        CalendarSyncedActivity synced = new CalendarSyncedActivity(
                syncedId, userId, "event", "evt-1", "Synced", null, null,
                Instant.parse("2026-12-12T10:00:00Z"), Instant.parse("2026-12-12T11:00:00Z"), false, true, true);
        when(repository.updateReminders(userId, syncedId, true, true)).thenReturn(Optional.empty());
        when(syncedRepository.updateReminders(userId, syncedId, true, true)).thenReturn(Optional.of(synced));

        CalendarActivityResponse updatedSynced = service.updateReminders(userId, syncedId, new CalendarReminderSettings(true, true));
        assertThat(updatedSynced.title()).isEqualTo("Synced");

        when(repository.updateReminders(userId, missingId, false, true)).thenReturn(Optional.empty());
        when(syncedRepository.updateReminders(userId, missingId, false, true)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.updateReminders(userId, missingId, settings))
                .isInstanceOf(CalendarActivityNotFoundException.class);
    }
}
