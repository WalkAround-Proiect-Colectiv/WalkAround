package services.applicationapi.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;
import services.applicationapi.calendar.service.CalendarActivitySync;
import services.applicationapi.events.configurations.EventCalendarProperties;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.service.calendar.EventInterestCalendarSyncImpl;
import services.applicationapi.user.model.User;

class EventInterestCalendarSyncTest {

    private CalendarActivitySync calendar;
    private EventInterestCalendarSyncImpl sync;

    @BeforeEach
    void setup() {
        calendar = mock(CalendarActivitySync.class);
        EventsProperties eventsProperties = new EventsProperties(
                "recorded", "", URI.create("https://serpapi.com"), Duration.ofSeconds(5),
                Duration.ofHours(1), ZoneId.of("Europe/Bucharest"),
                URI.create("https://nominatim.openstreetmap.org"), Duration.ofSeconds(5), "agent");
        EventCalendarProperties calendarProperties = new EventCalendarProperties(Duration.ofMinutes(90));
        sync = new EventInterestCalendarSyncImpl(calendar, eventsProperties, calendarProperties);
    }

    @Test
    void upsertComputesTimedAndAllDayRangesAndFormatsLocationAndText() {
        User user = new User("Ana", "Pop", null);
        Instant start = Instant.parse("2026-12-10T18:00:00Z");

        EventInterest timed = new EventInterest(user, "evt-1", "cluj",
                new EventSnapshot("Concert\u0000Night", start, false, "Dec 10",
                        "Arena", "Strada 1", "Line 1\nLine\u0007 2", null, null, null),
                start);

        sync.upsert(timed);

        ArgumentCaptor<CalendarSyncedActivityDraft> captor = ArgumentCaptor.forClass(CalendarSyncedActivityDraft.class);
        verify(calendar).upsert(captor.capture());
        CalendarSyncedActivityDraft draft = captor.getValue();
        assertThat(draft.userId()).isEqualTo(user.getId());
        assertThat(draft.source()).isEqualTo("upcoming_event");
        assertThat(draft.sourceActivityId()).isEqualTo(timed.getId().toString());
        assertThat(draft.title()).isEqualTo("Concert Night");
        assertThat(draft.description()).isEqualTo("Line 1\nLine  2");
        assertThat(draft.location()).isEqualTo("Arena, Strada 1");
        assertThat(draft.startsAt()).isEqualTo(start);
        assertThat(draft.endsAt()).isEqualTo(start.plus(Duration.ofMinutes(90)));
        assertThat(draft.allDay()).isFalse();

        Instant allDayStart = Instant.parse("2026-12-10T22:00:00Z"); // 2026-12-11 00:00 Europe/Bucharest
        EventInterest allDay = new EventInterest(user, "evt-2", "cluj",
                new EventSnapshot("Festival", allDayStart, true, "Dec 11",
                        "Central Park", "central park", null, null, null, null),
                allDayStart);

        sync.upsert(allDay);

        verify(calendar, org.mockito.Mockito.times(2)).upsert(captor.capture());
        CalendarSyncedActivityDraft allDayDraft = captor.getValue();
        assertThat(allDayDraft.allDay()).isTrue();
        assertThat(allDayDraft.location()).isEqualTo("Central Park");
        assertThat(allDayDraft.endsAt()).isEqualTo(Instant.parse("2026-12-11T22:00:00Z"));
    }

    @Test
    void upsertTruncatesWithoutSplittingSurrogatePairsAndRemoveDelegatesToCalendar() {
        User user = new User("Ana", "Pop", null);
        Instant start = Instant.parse("2026-12-10T18:00:00Z");
        String longTitle = "A".repeat(159) + "\uD83C\uDFB5"; // 161 chars; surrogate pair at 159-160

        EventInterest interest = new EventInterest(user, "evt-3", "cluj",
                new EventSnapshot(longTitle, start, false, "Dec 10",
                        null, "Only Address", null, null, null, null),
                start);

        sync.upsert(interest);

        ArgumentCaptor<CalendarSyncedActivityDraft> captor = ArgumentCaptor.forClass(CalendarSyncedActivityDraft.class);
        verify(calendar).upsert(captor.capture());
        assertThat(captor.getValue().title()).hasSize(159);
        assertThat(captor.getValue().location()).isEqualTo("Only Address");

        sync.remove(interest);
        verify(calendar).remove(user.getId(), "upcoming_event", interest.getId().toString());
    }
}
