package services.applicationapi.calendar.service;

import services.applicationapi.calendar.model.CalendarReminderDraft;

/** Called in the same transaction as the activity write by any calendar source. */
public interface CalendarReminderScheduler {

    void synchronize(CalendarReminderDraft draft, boolean inApp, boolean email);
}
