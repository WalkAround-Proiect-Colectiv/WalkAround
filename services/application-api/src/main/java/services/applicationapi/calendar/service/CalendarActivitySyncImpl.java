package services.applicationapi.calendar.service;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;
import services.applicationapi.calendar.repository.CalendarChangeOutboxRepository;
import services.applicationapi.calendar.repository.CalendarSyncedActivityRepository;
import services.applicationapi.notifications.model.NotificationTarget;

@Service
public class CalendarActivitySyncImpl implements CalendarActivitySync {

    private static final Logger log = LoggerFactory.getLogger(CalendarActivitySyncImpl.class);

    private final CalendarSyncedActivityRepository activities;
    private final CalendarReminderScheduler reminders;
    private final CalendarChangeOutboxRepository changes;

    public CalendarActivitySyncImpl(CalendarSyncedActivityRepository activities,
            CalendarReminderScheduler reminders, CalendarChangeOutboxRepository changes) {
        this.activities = activities;
        this.reminders = reminders;
        this.changes = changes;
    }

    @Override
    @Transactional
    public void upsert(CalendarSyncedActivityDraft activity) {
        CalendarSyncedActivityDraft cleaned = validate(activity);
        var result = activities.upsert(cleaned);
        if (!result.changed()) return;

        CalendarSyncedActivity saved = result.activity();
        reminders.synchronize(reminderDraft(saved), saved.notifyInApp(), saved.notifyEmail());
        changes.append(saved.userId());
        log.info("Synchronized calendar activity {} from {} for user {}",
                saved.sourceActivityId(), saved.source(), saved.userId());
    }

    @Override
    @Transactional
    public void remove(UUID userId, String source, String sourceActivityId) {
        validateIdentity(userId, source, sourceActivityId);
        activities.remove(userId, source, sourceActivityId).ifPresent(removed -> {
            reminders.synchronize(reminderDraft(removed), false, false);
            changes.append(userId);
            log.info("Removed calendar activity {} from {} for user {}", sourceActivityId, source, userId);
        });
    }

    private CalendarReminderDraft reminderDraft(CalendarSyncedActivity activity) {
        return new CalendarReminderDraft(activity.userId(), activity.source(), activity.sourceActivityId(),
                activity.title(), activity.startsAt(), new NotificationTarget("calendar_activity", Map.of(
                        "activityId", activity.id().toString(), "startsAt", activity.startsAt().toString())));
    }

    private CalendarSyncedActivityDraft validate(CalendarSyncedActivityDraft activity) {
        if (activity == null) throw new InvalidCalendarActivityException("Valid calendar activity is required");
        validateIdentity(activity.userId(), activity.source(), activity.sourceActivityId());
        String title = cleanText(activity.title(), 160, false);
        String description = cleanText(activity.description(), 2000, true);
        String location = cleanText(activity.location(), 200, false);
        if (title == null || activity.startsAt() == null || activity.endsAt() == null
                || !activity.endsAt().isAfter(activity.startsAt())
                || Duration.between(activity.startsAt(), activity.endsAt()).compareTo(Duration.ofDays(366)) > 0) {
            throw new InvalidCalendarActivityException("Invalid calendar activity details");
        }
        return new CalendarSyncedActivityDraft(activity.userId(), activity.source(), activity.sourceActivityId(),
                title, description, location, activity.startsAt(), activity.endsAt(), activity.allDay());
    }

    private void validateIdentity(UUID userId, String source, String sourceActivityId) {
        if (userId == null || source == null || "calendar_manual".equals(source)
                || !source.matches("[A-Za-z][A-Za-z0-9_.-]{0,31}")
                || sourceActivityId == null || sourceActivityId.isBlank()
                || sourceActivityId.length() > 80
                || sourceActivityId.codePoints().anyMatch(Character::isISOControl)) {
            throw new InvalidCalendarActivityException("Invalid calendar activity identity");
        }
    }

    private String cleanText(String value, int maxLength, boolean allowLineBreaks) {
        if (value == null) return null;
        String cleaned = value.strip();
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() > maxLength || cleaned.codePoints().anyMatch(character ->
                Character.isISOControl(character)
                        && !(allowLineBreaks && (character == '\n' || character == '\r' || character == '\t')))) {
            throw new InvalidCalendarActivityException("Invalid calendar activity text");
        }
        return cleaned;
    }
}
