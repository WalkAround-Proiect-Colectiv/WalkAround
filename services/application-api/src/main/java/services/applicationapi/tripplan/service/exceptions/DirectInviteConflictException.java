package services.applicationapi.tripplan.service.exceptions;

/** The invitation cannot be sent or answered; the message is shown to the user. */
public class DirectInviteConflictException extends RuntimeException {
    public DirectInviteConflictException(String message) {
        super(message);
    }
}
