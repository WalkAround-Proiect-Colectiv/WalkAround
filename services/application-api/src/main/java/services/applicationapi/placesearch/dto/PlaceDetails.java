package services.applicationapi.placesearch.dto;

import java.util.List;

/**
 * Optional details of a map POI. {@code descriptionSource} is "OpenStreetMap" or "Wikipedia";
 * {@code descriptionUrl} links to the Wikipedia article whose summary was used, for attribution.
 * {@code photos} are the linked Wikipedia article's photos, in page order; never null.
 */
public record PlaceDetails(
        String id,
        String openingHours,
        String description,
        String descriptionSource,
        String descriptionUrl,
        List<Photo> photos
) {

    /**
     * A Wikimedia-hosted photo: {@code thumbnailUrl} for the card, {@code fullUrl} for the full-screen view,
     * and {@code source}/{@code sourceUrl} (the image's own Wikipedia file page, or the article) to credit it.
     */
    public record Photo(String thumbnailUrl, String fullUrl, String caption, String source, String sourceUrl) {}

    public PlaceDetails {
        photos = photos == null ? List.of() : List.copyOf(photos);
    }

    public static PlaceDetails empty(String id) {
        return new PlaceDetails(id, null, null, null, null, List.of());
    }
}
