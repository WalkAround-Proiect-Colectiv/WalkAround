package services.applicationapi.placesearch.dto;

/**
 * Optional details of a map POI. {@code descriptionSource} is "OpenStreetMap" or "Wikipedia";
 * {@code descriptionUrl} links to the Wikipedia article whose summary was used, for attribution.
 */
public record PlaceDetails(
        String id,
        String openingHours,
        String description,
        String descriptionSource,
        String descriptionUrl
) {}
