package services.applicationapi.journal.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class JournalDayException extends ResponseStatusException {
    public JournalDayException(HttpStatus status, String reason) {
        super(status, reason);
    }
}
