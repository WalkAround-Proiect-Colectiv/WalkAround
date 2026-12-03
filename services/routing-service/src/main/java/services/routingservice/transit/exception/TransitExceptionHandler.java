package services.routingservice.transit.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import services.routingservice.transit.controllers.TransitRouteController;

/** Runs before the service-wide handler, and only for the public transport endpoint. */
@RestControllerAdvice(assignableTypes = TransitRouteController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TransitExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(TransitExceptionHandler.class);

    @ExceptionHandler(TransitUnavailableException.class)
    public ProblemDetail unavailable(TransitUnavailableException exception) {
        log.warn("Public transport search unavailable: {}", exception.getMessage());
        return ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE,
                "Public transport is unavailable right now. Please try again later.");
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentNotValidException.class})
    public ProblemDetail invalid(Exception exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
                "Choose a start and a destination in Romania and at least one vehicle.");
    }
}
