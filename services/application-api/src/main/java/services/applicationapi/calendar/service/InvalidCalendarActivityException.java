package services.applicationapi.calendar.service;

public class InvalidCalendarActivityException extends RuntimeException {
    public InvalidCalendarActivityException(String message) {
        super(message);
    }
}
