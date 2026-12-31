package services.applicationapi.journalplaces.service;

import org.springframework.http.HttpStatus;

/** An expected failure whose message can be shown to the user. */
public class JournalPlacesException extends RuntimeException {

    private final HttpStatus status;

    public JournalPlacesException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public JournalPlacesException(HttpStatus status, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }
}
