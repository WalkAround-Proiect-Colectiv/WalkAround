package services.applicationapi.calendar.service;

public interface CalendarEmailOutboxRelay {

    void deliverPending();
}
