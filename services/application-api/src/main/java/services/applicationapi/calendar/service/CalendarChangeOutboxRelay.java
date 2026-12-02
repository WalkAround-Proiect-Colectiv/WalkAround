package services.applicationapi.calendar.service;

public interface CalendarChangeOutboxRelay {

    void publishPending();
}
