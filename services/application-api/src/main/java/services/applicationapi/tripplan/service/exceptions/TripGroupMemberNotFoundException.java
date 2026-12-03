package services.applicationapi.tripplan.service.exceptions;

public class TripGroupMemberNotFoundException extends RuntimeException {

    public TripGroupMemberNotFoundException() {
        super("Trip group member was not found");
    }
}
