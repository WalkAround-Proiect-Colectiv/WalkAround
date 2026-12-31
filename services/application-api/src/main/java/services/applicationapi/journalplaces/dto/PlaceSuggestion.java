package services.applicationapi.journalplaces.dto;

/** A search result that exists on the application map. {@code type} is the OpenStreetMap value, e.g. {@code museum}. */
public record PlaceSuggestion(String poiId, String name, String type, String address,
                              double latitude, double longitude) {
}
