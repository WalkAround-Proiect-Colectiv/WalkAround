package services.applicationapi.calendar.controllers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import services.applicationapi.calendar.service.CalendarActivityNotFoundException;
import services.applicationapi.calendar.service.CalendarAuthenticationException;
import services.applicationapi.calendar.service.InvalidCalendarActivityException;

@RestControllerAdvice(assignableTypes = CalendarActivityController.class)
public class CalendarActivityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(CalendarActivityExceptionHandler.class);

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
    ResponseEntity<ProblemDetail> malformed() {
        return problem(HttpStatus.BAD_REQUEST, "Valid calendar details are required");
    }

    @ExceptionHandler(InvalidCalendarActivityException.class)
    ResponseEntity<ProblemDetail> invalid(InvalidCalendarActivityException exception) {
        return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(CalendarActivityNotFoundException.class)
    ResponseEntity<ProblemDetail> notFound() {
        return problem(HttpStatus.NOT_FOUND, "Activity not found");
    }

    @ExceptionHandler(CalendarAuthenticationException.class)
    ResponseEntity<ProblemDetail> unauthenticated() {
        return problem(HttpStatus.UNAUTHORIZED, "Sign in to use the calendar");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception exception) {
        log.error("Calendar request failed", exception);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Calendar is temporarily unavailable");
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
