package services.applicationapi.calendar.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.dto.CalendarActivityResponse;
import services.applicationapi.calendar.dto.CalendarReminderSettings;
import services.applicationapi.calendar.dto.CreateCalendarActivityRequest;
import services.applicationapi.calendar.model.CalendarActivity;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.repository.CalendarActivityRepository;
import services.applicationapi.calendar.repository.CalendarChangeOutboxRepository;
import services.applicationapi.calendar.repository.CalendarSyncedActivityRepository;
import services.applicationapi.notifications.model.NotificationTarget;

@Service
public class CalendarActivityServiceImpl implements CalendarActivityService {

    private static final Logger log = LoggerFactory.getLogger(CalendarActivityServiceImpl.class);
    private static final Duration MAX_VISIBLE_RANGE = Duration.ofDays(367);

    private final CalendarActivityRepository repository;
    private final CalendarSyncedActivityRepository syncedRepository;
    private final CalendarChangeOutboxRepository changes;
    private final CalendarReminderScheduler reminderScheduler;

    public CalendarActivityServiceImpl(CalendarActivityRepository repository,
            CalendarSyncedActivityRepository syncedRepository, CalendarChangeOutboxRepository changes,
            CalendarReminderScheduler reminderScheduler) {
        this.repository = repository;
        this.syncedRepository = syncedRepository;
        this.changes = changes;
        this.reminderScheduler = reminderScheduler;
    }

    @Override
    @Transactional
    public CalendarActivityResponse create(UUID userId, CreateCalendarActivityRequest request) {
        if (userId == null || request == null || request.reminders() == null) {
            throw new InvalidCalendarActivityException("Valid activity details are required");
        }

        String title = cleanRequired(request.title(), 160);
        String description = cleanOptional(request.description(), 2000, true);
        Instant start = request.startsAt();
        Instant end = request.endsAt();
        if (start == null || end == null || !end.isAfter(start)
                || tooLong(start, end, Duration.ofDays(366))) {
            throw new InvalidCalendarActivityException("Activity end must be after its start");
        }

        CalendarReminderSettings reminders = request.reminders();
        if (reminders.inApp() == null || reminders.email() == null) {
            throw new InvalidCalendarActivityException("Choose valid notification settings");
        }

        CalendarActivity activity = new CalendarActivity(
                UUID.randomUUID(), userId, title, description, start, end,
                reminders.inApp(), reminders.email()
        );
        repository.insert(activity);
        synchronizeReminders(activity);
        changes.append(userId);
        log.info("Created calendar activity {} for user {}", activity.id(), userId);
        return CalendarActivityResponse.from(activity);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CalendarActivityResponse> list(UUID userId, Instant from, Instant until) {
        if (userId == null || from == null || until == null || !until.isAfter(from)
                || tooLong(from, until, MAX_VISIBLE_RANGE)) {
            throw new InvalidCalendarActivityException("Choose a calendar range up to one year");
        }
        List<CalendarActivityResponse> activities = new ArrayList<>();
        repository.findOverlapping(userId, from, until).stream()
                .map(CalendarActivityResponse::from)
                .forEach(activities::add);
        syncedRepository.findOverlapping(userId, from, until).stream()
                .map(CalendarActivityResponse::from)
                .forEach(activities::add);
        activities.sort(Comparator.comparing(CalendarActivityResponse::startsAt)
                .thenComparing(CalendarActivityResponse::id));
        return List.copyOf(activities);
    }

    @Override
    @Transactional
    public CalendarActivityResponse updateReminders(UUID userId, UUID id, CalendarReminderSettings settings) {
        if (userId == null || id == null || settings == null
                || settings.inApp() == null || settings.email() == null) {
            throw new InvalidCalendarActivityException("Choose valid notification settings");
        }
        var manual = repository.updateReminders(userId, id, settings.inApp(), settings.email());
        if (manual.isPresent()) {
            CalendarActivity activity = manual.get();
            synchronizeReminders(activity);
            changes.append(userId);
            log.debug("Updated reminders for calendar activity {} belonging to user {}", id, userId);
            return CalendarActivityResponse.from(activity);
        }

        CalendarSyncedActivity activity = syncedRepository.updateReminders(userId, id, settings.inApp(), settings.email())
                .orElseThrow(CalendarActivityNotFoundException::new);
        reminderScheduler.synchronize(new CalendarReminderDraft(
                activity.userId(), activity.source(), activity.sourceActivityId(), activity.title(),
                activity.startsAt(), new NotificationTarget("calendar_activity", Map.of(
                        "activityId", activity.id().toString(), "startsAt", activity.startsAt().toString()))
        ), activity.notifyInApp(), activity.notifyEmail());
        changes.append(userId);
        log.debug("Updated reminders for calendar activity {} belonging to user {}", id, userId);
        return CalendarActivityResponse.from(activity);
    }

    private String cleanRequired(String value, int maxLength) {
        String cleaned = cleanOptional(value, maxLength, false);
        if (cleaned == null) throw new InvalidCalendarActivityException("Activity title is required");
        return cleaned;
    }

    private void synchronizeReminders(CalendarActivity activity) {
        reminderScheduler.synchronize(new CalendarReminderDraft(
                activity.userId(), "calendar_manual", activity.id().toString(), activity.title(),
                activity.startsAt(), new NotificationTarget("calendar_activity", Map.of(
                        "activityId", activity.id().toString(), "startsAt", activity.startsAt().toString()))
        ), activity.notifyInApp(), activity.notifyEmail());
    }

    private boolean tooLong(Instant start, Instant end, Duration maximum) {
        try {
            return Duration.between(start, end).compareTo(maximum) > 0;
        } catch (ArithmeticException exception) {
            return true;
        }
    }

    private String cleanOptional(String value, int maxLength, boolean allowLineBreaks) {
        if (value == null) return null;
        String cleaned = value.strip();
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() > maxLength || cleaned.codePoints().anyMatch(character ->
                Character.isISOControl(character)
                        && !(allowLineBreaks && (character == '\n' || character == '\r' || character == '\t')))) {
            throw new InvalidCalendarActivityException("Activity text contains invalid characters or is too long");
        }
        return cleaned;
    }
}
