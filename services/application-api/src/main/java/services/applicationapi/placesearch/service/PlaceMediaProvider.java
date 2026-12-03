package services.applicationapi.placesearch.service;

import java.util.List;

/**
 * Text and photos about a POI from an outside source, looked up by the POI's OSM {@code wikipedia} tag
 * ("lang:Title"). Implementations return null or an empty list when there is nothing to show or the source is
 * unavailable; they never throw for a missing or unknown article.
 */
public interface PlaceMediaProvider {

    /** The name the app credits the text and photos to, for example "Wikipedia". */
    String sourceName();

    /** A short description of the place, its lead image, or both; null when there is neither. */
    Summary summary(String wikipediaTag);

    /** Photos that show the place, in display order; never null. */
    List<Photo> photos(String wikipediaTag);

    /**
     * {@code text} or {@code imageUrl} may be null, but not both. {@code url} is the page to credit,
     * {@code imageUrl} a thumbnail and {@code fullImageUrl} a larger version, when available.
     */
    record Summary(String text, String url, String imageUrl, String fullImageUrl) {
        public Summary(String text, String url, String imageUrl) {
            this(text, url, imageUrl, null);
        }
    }

    /** One photo: a thumbnail, a larger version, an optional caption and the page that credits it. */
    record Photo(String thumbnailUrl, String fullUrl, String caption, String pageUrl) {}
}
