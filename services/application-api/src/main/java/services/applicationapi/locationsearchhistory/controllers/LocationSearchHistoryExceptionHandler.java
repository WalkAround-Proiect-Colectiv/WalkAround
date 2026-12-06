package services.applicationapi.locationsearchhistory.controllers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import services.applicationapi.locationsearchhistory.service.InvalidLocationSearchHistoryException;
import services.applicationapi.locationsearchhistory.service.LocationSearchHistoryAuthenticationException;

@RestControllerAdvice(assignableTypes = LocationSearchHistoryController.class)
public class LocationSearchHistoryExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(LocationSearchHistoryExceptionHandler.class);

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadableBody() {
        return problem(HttpStatus.BAD_REQUEST, "Invalid location search history request");
    }

    @ExceptionHandler(InvalidLocationSearchHistoryException.class)
    ResponseEntity<ProblemDetail> invalidRequest(InvalidLocationSearchHistoryException exception) {
        return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(LocationSearchHistoryAuthenticationException.class)
    ResponseEntity<ProblemDetail> unauthenticated() {
        return problem(HttpStatus.UNAUTHORIZED, "Sign in to use location search history");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception exception) {
        log.error("Location search history request failed", exception);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Location search history is temporarily unavailable");
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
