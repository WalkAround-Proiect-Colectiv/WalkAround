package services.applicationapi.events.service.calendar;

import services.applicationapi.events.model.EventInterest;

/** Keeps one calendar entry for each saved upcoming event. */
public interface EventInterestCalendarSync {

    void upsert(EventInterest interest);

    void remove(EventInterest interest);
}
