package services.applicationapi.events.service.calendar;

import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;
import services.applicationapi.calendar.service.CalendarActivitySync;
import services.applicationapi.events.configurations.EventCalendarProperties;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.EventInterest;

@Service
public class EventInterestCalendarSyncImpl implements EventInterestCalendarSync {

    private static final Logger log = LoggerFactory.getLogger(EventInterestCalendarSyncImpl.class);
    private static final String SOURCE = "upcoming_event";

    private final CalendarActivitySync calendar;
    private final EventsProperties eventsProperties;
    private final EventCalendarProperties calendarProperties;

    public EventInterestCalendarSyncImpl(CalendarActivitySync calendar, EventsProperties eventsProperties,
            EventCalendarProperties calendarProperties) {
        this.calendar = calendar;
        this.eventsProperties = eventsProperties;
        this.calendarProperties = calendarProperties;
    }

    @Override
    public void upsert(EventInterest interest) {
        Instant start = interest.getStartsAt();
        Instant end = interest.isAllDay()
                ? start.atZone(eventsProperties.timeZone()).toLocalDate().plusDays(1)
                        .atStartOfDay(eventsProperties.timeZone()).toInstant()
                : start.plus(calendarProperties.defaultTimedDuration());

        calendar.upsert(new CalendarSyncedActivityDraft(
                interest.getUser().getId(), SOURCE, interest.getId().toString(),
                clean(interest.getTitle(), 160, false), clean(interest.getDescription(), 2000, true),
                location(interest), start, end, interest.isAllDay()));
        log.debug("Synchronized saved event {} with calendar for user {}",
                interest.getId(), interest.getUser().getId());
    }

    @Override
    public void remove(EventInterest interest) {
        calendar.remove(interest.getUser().getId(), SOURCE, interest.getId().toString());
        log.debug("Removed saved event {} from calendar for user {}",
                interest.getId(), interest.getUser().getId());
    }

    private String location(EventInterest interest) {
        String venue = clean(interest.getVenueName(), 200, false);
        String address = clean(interest.getAddress(), 200, false);
        if (venue == null) return address;
        if (address == null || address.equalsIgnoreCase(venue)) return venue;
        return clean(venue + ", " + address, 200, false);
    }

    private String clean(String value, int maximumLength, boolean allowLineBreaks) {
        if (value == null) return null;
        String pattern = allowLineBreaks ? "[\\p{Cntrl}&&[^\\n\\r\\t]]" : "\\p{Cntrl}";
        String cleaned = value.replaceAll(pattern, " ").strip();
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() <= maximumLength) return cleaned;
        int end = Character.isHighSurrogate(cleaned.charAt(maximumLength - 1))
                ? maximumLength - 1 : maximumLength;
        return cleaned.substring(0, end);
    }
}
