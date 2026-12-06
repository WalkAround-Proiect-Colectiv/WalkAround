package services.applicationapi.locationsearchhistory.service;

public class LocationSearchHistoryAuthenticationException extends RuntimeException {

    public LocationSearchHistoryAuthenticationException() {
        super("Sign in to use location search history");
    }
}
