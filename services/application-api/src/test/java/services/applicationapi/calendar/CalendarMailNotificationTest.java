package services.applicationapi.calendar;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.applicationapi.calendar.configurations.CalendarMailProperties;
import services.applicationapi.calendar.configurations.CalendarReminderProperties;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.model.DueCalendarReminder;
import services.applicationapi.calendar.model.PendingCalendarEmail;
import services.applicationapi.calendar.repository.CalendarEmailOutboxRepository;
import services.applicationapi.calendar.repository.CalendarReminderRepository;
import services.applicationapi.calendar.service.CalendarEmailOutboxRelayImpl;
import services.applicationapi.calendar.service.CalendarMailSender.MailOutcome;
import services.applicationapi.calendar.service.CalendarReminderDispatcherImpl;
import services.applicationapi.calendar.service.CalendarReminderSchedulerImpl;
import services.applicationapi.calendar.service.InvalidCalendarActivityException;
import services.applicationapi.calendar.service.MailjetCalendarMailSender;
import services.applicationapi.notifications.model.NotificationDraft;
import services.applicationapi.notifications.model.NotificationTarget;
import services.applicationapi.notifications.service.NotificationInboxWriter;

class CalendarMailNotificationTest {

    private static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    @Test
    void schedulerSynchronizesOutboxAndSchedulesFutureOrNearestPassedOffsets() {
        CalendarReminderRepository reminders = mock(CalendarReminderRepository.class);
        CalendarEmailOutboxRepository emailOutbox = mock(CalendarEmailOutboxRepository.class);
        CalendarReminderProperties properties = new CalendarReminderProperties(
                List.of(Duration.ofHours(24), Duration.ofHours(1)), Duration.ofMinutes(1), 50);
        var scheduler = new CalendarReminderSchedulerImpl(reminders, emailOutbox, properties, CLOCK);

        UUID userId = UUID.randomUUID();
        NotificationTarget target = new NotificationTarget("calendar", Map.of("activityId", "act-1"));

        assertThatThrownBy(() -> scheduler.synchronize(
                new CalendarReminderDraft(userId, "calendar", "act-1", " ", NOW.plusSeconds(3600), target),
                true, true))
                .isInstanceOf(InvalidCalendarActivityException.class);
        assertThatThrownBy(() -> scheduler.synchronize(
                new CalendarReminderDraft(userId, "1bad", "act-1", "Walk", NOW.plusSeconds(3600), target),
                true, true))
                .isInstanceOf(InvalidCalendarActivityException.class);

        Instant twoHoursAhead = NOW.plus(Duration.ofHours(2));
        CalendarReminderDraft draft = new CalendarReminderDraft(
                userId, "calendar", "act-1", "Walk", twoHoursAhead, target);
        scheduler.synchronize(draft, true, true);

        verify(emailOutbox).synchronizePending(userId, "calendar", "act-1", twoHoursAhead, "Walk", true, NOW);
        verify(reminders).removePending(userId, "calendar", "act-1");
        verify(reminders).insert(draft, 3600L, NOW.plus(Duration.ofHours(1)), true, true);
        verify(reminders, never()).insert(eq(draft), eq(86400L), any(), eq(true), eq(true));

        Instant thirtyMinutesAhead = NOW.plus(Duration.ofMinutes(30));
        CalendarReminderDraft soonDraft = new CalendarReminderDraft(
                userId, "calendar", "act-2", "Soon", thirtyMinutesAhead, target);
        scheduler.synchronize(soonDraft, false, true);
        verify(reminders).insert(soonDraft, 3600L, NOW, false, true);

        CalendarReminderDraft disabledDraft = new CalendarReminderDraft(
                userId, "calendar", "act-3", "Off", twoHoursAhead, target);
        scheduler.synchronize(disabledDraft, false, false);
        verify(reminders, never()).insert(eq(disabledDraft), any(Long.class), any(), eq(false), eq(false));
    }

    @Test
    void dispatcherRoutesInAppAndEmailRemindersAndSkipsPastStarts() {
        CalendarReminderRepository reminders = mock(CalendarReminderRepository.class);
        NotificationInboxWriter inboxWriter = mock(NotificationInboxWriter.class);
        CalendarEmailOutboxRepository emailOutbox = mock(CalendarEmailOutboxRepository.class);
        CalendarReminderProperties properties = new CalendarReminderProperties(
                List.of(Duration.ofHours(1)), Duration.ofMinutes(1), 20);
        var dispatcher = new CalendarReminderDispatcherImpl(reminders, inboxWriter, emailOutbox, properties, CLOCK);

        UUID userId = UUID.randomUUID();
        NotificationTarget target = new NotificationTarget("calendar", Map.of("id", "1"));
        DueCalendarReminder past = new DueCalendarReminder(
                UUID.randomUUID(), userId, "calendar", "a1", "Past", NOW, 3600L, target, true, true);
        DueCalendarReminder inAppOnly = new DueCalendarReminder(
                UUID.randomUUID(), userId, "calendar", "a2", "InApp", NOW.plusSeconds(1800), 3600L, target, true, false);
        DueCalendarReminder emailOnly = new DueCalendarReminder(
                UUID.randomUUID(), userId, "calendar", "a3", "Email", NOW.plusSeconds(1800), 3600L, target, false, true);
        DueCalendarReminder both = new DueCalendarReminder(
                UUID.randomUUID(), userId, "calendar", "a4", "Both", NOW.plusSeconds(1800), 3600L, target, true, true);

        when(reminders.lockDue(NOW, 20)).thenReturn(List.of(past, inAppOnly, emailOnly, both));

        dispatcher.dispatchDue();

        verify(reminders).markProcessed(past.id(), NOW, false);
        verify(inboxWriter, org.mockito.Mockito.times(2)).publish(any(NotificationDraft.class));
        verify(emailOutbox).enqueue(emailOnly);
        verify(emailOutbox).enqueue(both);
        verify(emailOutbox, never()).enqueue(inAppOnly);
        verify(reminders).markProcessed(inAppOnly.id(), NOW, true);
        verify(reminders).markProcessed(emailOnly.id(), NOW, true);
        verify(reminders).markProcessed(both.id(), NOW, true);
    }

    @Test
    void outboxRelayHandlesOutcomesBackoffAndExceptionsWithoutAbortingBatch() {
        CalendarEmailOutboxRepository repository = mock(CalendarEmailOutboxRepository.class);
        var sender = mock(services.applicationapi.calendar.service.CalendarMailSender.class);
        CalendarMailProperties properties = new CalendarMailProperties(
                "k", "s", "noreply@walkaround.test", "WalkAround",
                URI.create("https://api.mailjet.com"), Duration.ofSeconds(5), Duration.ofSeconds(30), 10);
        var relay = new CalendarEmailOutboxRelayImpl(repository, sender, properties, CLOCK);

        PendingCalendarEmail sent = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Sent", NOW.plusSeconds(3600), 3600L, 0, "a@test.com");
        PendingCalendarEmail rejected = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Rejected", NOW.plusSeconds(3600), 3600L, 0, "b@test.com");
        PendingCalendarEmail retried = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Retried", NOW.plusSeconds(3600), 3600L, 2, "c@test.com");
        PendingCalendarEmail cappedRetry = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Capped", NOW.plusSeconds(3600), 3600L, 10, "d@test.com");
        PendingCalendarEmail throwing = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Boom", NOW.plusSeconds(3600), 3600L, 0, "e@test.com");

        when(repository.lockDue(NOW, 10)).thenReturn(List.of(throwing, sent, rejected, retried, cappedRetry));
        when(sender.send(throwing)).thenThrow(new RuntimeException("transient"));
        when(sender.send(sent)).thenReturn(MailOutcome.SENT);
        when(sender.send(rejected)).thenReturn(MailOutcome.REJECTED);
        when(sender.send(retried)).thenReturn(MailOutcome.RETRY);
        when(sender.send(cappedRetry)).thenReturn(MailOutcome.RETRY);

        relay.deliverPending();

        verify(repository).markSent(sent.id(), NOW);
        verify(repository).fail(rejected.id(), NOW);
        verify(repository).retry(retried.id(), NOW.plusSeconds(240));
        verify(repository).retry(cappedRetry.id(), NOW.plusSeconds(3600));
    }

    @Test
    void mailjetSenderValidatesConfigurationAndMapsResponses() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://api.mailjet.com");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        CalendarMailProperties unconfigured = new CalendarMailProperties(
                "", "", "noreply@walkaround.test", "WalkAround",
                URI.create("https://api.mailjet.com"), Duration.ofSeconds(5), Duration.ofSeconds(30), 10);
        PendingCalendarEmail email = new PendingCalendarEmail(
                UUID.randomUUID(), UUID.randomUUID(), "Hike", Instant.parse("2026-12-10T14:30:00Z"),
                3600L, 0, "walker@example.com");

        assertThat(new MailjetCalendarMailSender(builder.build(), unconfigured).send(email))
                .isEqualTo(MailOutcome.RETRY);

        CalendarMailProperties configured = new CalendarMailProperties(
                "pub", "priv", "noreply@walkaround.test", "WalkAround",
                URI.create("https://api.mailjet.com"), Duration.ofSeconds(5), Duration.ofSeconds(30), 10);
        RestClient.Builder configuredBuilder = RestClient.builder().baseUrl("https://api.mailjet.com");
        MockRestServiceServer configuredServer = MockRestServiceServer.bindTo(configuredBuilder).build();
        MailjetCalendarMailSender sender = new MailjetCalendarMailSender(configuredBuilder.build(), configured);

        assertThat(sender.send(new PendingCalendarEmail(
                email.id(), email.userId(), "Hike", email.startsAt(), 3600L, 0, " ")))
                .isEqualTo(MailOutcome.REJECTED);
        server.verify();

        String expectedAuth = "Basic " + Base64.getEncoder()
                .encodeToString("pub:priv".getBytes(StandardCharsets.UTF_8));

        configuredServer.expect(once(), requestTo("https://api.mailjet.com/v3.1/send"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, expectedAuth))
                .andExpect(content().string(org.hamcrest.Matchers.containsString(email.id().toString())))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Calendar reminder: Hike")))
                .andRespond(withSuccess("{\"Messages\":[{\"Status\":\"success\"}]}", MediaType.APPLICATION_JSON));
        configuredServer.expect(once(), requestTo("https://api.mailjet.com/v3.1/send"))
                .andRespond(withSuccess("{\"Messages\":[{\"Status\":\"error\"}]}", MediaType.APPLICATION_JSON));
        configuredServer.expect(once(), requestTo("https://api.mailjet.com/v3.1/send"))
                .andRespond(withBadRequest());
        configuredServer.expect(once(), requestTo("https://api.mailjet.com/v3.1/send"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        configuredServer.expect(once(), requestTo("https://api.mailjet.com/v3.1/send"))
                .andRespond(withServerError());

        assertThat(sender.send(email)).isEqualTo(MailOutcome.SENT);
        assertThat(sender.send(email)).isEqualTo(MailOutcome.REJECTED);
        assertThat(sender.send(email)).isEqualTo(MailOutcome.REJECTED);
        assertThat(sender.send(email)).isEqualTo(MailOutcome.RETRY);
        assertThat(sender.send(email)).isEqualTo(MailOutcome.RETRY);

        configuredServer.verify();
    }

    @Test
    void calendarMailPropertiesRejectsInvalidSettings() {
        assertThatThrownBy(() -> new CalendarMailProperties(
                "k", "s", "noreply@walkaround.test", "WalkAround",
                URI.create("http://api.mailjet.com"), Duration.ofSeconds(5), Duration.ofSeconds(30), 10))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(mock(CalendarEmailOutboxRepository.class));
    }
}
