package services.applicationapi.tripplan.controllers.exceptionhandlers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import services.applicationapi.tripplan.controllers.TripGroupDirectInviteController;
import services.applicationapi.tripplan.service.exceptions.DirectInviteConflictException;
import services.applicationapi.tripplan.service.exceptions.DirectInviteNotFoundException;
import services.applicationapi.tripplan.service.exceptions.InvalidTripGroupException;
import services.applicationapi.tripplan.service.exceptions.TripGroupForbiddenException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;

@RestControllerAdvice(assignableTypes = TripGroupDirectInviteController.class)
public class TripGroupDirectInviteExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(TripGroupDirectInviteExceptionHandler.class);

    @ExceptionHandler(InvalidTripGroupException.class)
    ResponseEntity<ProblemDetail> invalid(InvalidTripGroupException exception) {
        return problem(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class})
    ResponseEntity<ProblemDetail> malformed() {
        return problem(HttpStatus.BAD_REQUEST, "Valid request details are required");
    }

    @ExceptionHandler(TripPlanAuthenticationException.class)
    ResponseEntity<ProblemDetail> unauthenticated() {
        return problem(HttpStatus.UNAUTHORIZED, "Please sign in again");
    }

    @ExceptionHandler(TripGroupNotFoundException.class)
    ResponseEntity<ProblemDetail> groupNotFound() {
        return problem(HttpStatus.NOT_FOUND, "Trip group was not found");
    }

    @ExceptionHandler(DirectInviteNotFoundException.class)
    ResponseEntity<ProblemDetail> notFound(DirectInviteNotFoundException exception) {
        return problem(HttpStatus.NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(TripGroupForbiddenException.class)
    ResponseEntity<ProblemDetail> forbidden() {
        return problem(HttpStatus.FORBIDDEN, "Only a group admin can invite people");
    }

    @ExceptionHandler(DirectInviteConflictException.class)
    ResponseEntity<ProblemDetail> conflict(DirectInviteConflictException exception) {
        return problem(HttpStatus.CONFLICT, exception.getMessage());
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception exception) {
        log.error("Unexpected group invitation failure", exception);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "The invitation could not be processed");
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
