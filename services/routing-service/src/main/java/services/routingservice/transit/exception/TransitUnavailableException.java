package services.routingservice.transit.exception;

public class TransitUnavailableException extends RuntimeException {
    public TransitUnavailableException(String message) {
        super(message);
    }
}
