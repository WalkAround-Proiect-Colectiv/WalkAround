package services.applicationapi.calendar.service;

import services.applicationapi.calendar.model.PendingCalendarEmail;

public interface CalendarMailSender {

    MailOutcome send(PendingCalendarEmail email);

    enum MailOutcome { SENT, RETRY, REJECTED }
}
