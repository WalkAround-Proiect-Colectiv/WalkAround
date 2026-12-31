package services.applicationapi.journalplaces.controllers;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import services.applicationapi.journalplaces.service.JournalPlacesException;

@RestControllerAdvice(assignableTypes = JournalPlacesController.class)
public class JournalPlacesExceptionHandler {

    @ExceptionHandler(JournalPlacesException.class)
    ResponseEntity<ProblemDetail> handleExpected(JournalPlacesException exception) {
        return problem(exception.status(), exception.getMessage());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    ResponseEntity<ProblemDetail> handleMalformed() {
        return problem(HttpStatus.BAD_REQUEST, "Check the place details and try again.");
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
