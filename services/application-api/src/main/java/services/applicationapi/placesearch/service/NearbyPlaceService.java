package services.applicationapi.placesearch.service;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import services.applicationapi.placesearch.dto.NearbyPlacePage;
import services.applicationapi.placesearch.dto.PlaceDetails;
import services.applicationapi.placesearch.repository.NearbyPlaceRepository;

@Service
public class NearbyPlaceService {

    private static final int PAGE_SIZE = 50;
    private static final Pattern OSM_POI_ID = Pattern.compile("osm:([nwr])/([1-9][0-9]{0,18})");
    private final NearbyPlaceRepository repository;
    private final PlaceMediaProvider media;

    public NearbyPlaceService(NearbyPlaceRepository repository, PlaceMediaProvider media) {
        this.repository = repository;
        this.media = media;
    }

    public NearbyPlacePage search(String type, double latitude, double longitude, int radiusMeters, int page) {
        if (!"police".equals(type)) {
            throw new InvalidPlaceSearchException("Nearby search supports type=police");
        }
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)
                || latitude < 43.4 || latitude > 48.5 || longitude < 19.5 || longitude > 30) {
            throw new InvalidPlaceSearchException("Nearby search requires a location inside the Romania coverage area");
        }
        if (radiusMeters < 1 || radiusMeters > 10000) {
            throw new InvalidPlaceSearchException("Radius must be between 1 and 10000 meters");
        }
        if (page < 0 || page == Integer.MAX_VALUE) {
            throw new InvalidPlaceSearchException("Invalid nearby search page");
        }
        try {
            var results = repository.findPolice(latitude, longitude, radiusMeters, (long) page * PAGE_SIZE, PAGE_SIZE + 1);
            boolean hasMore = results.size() > PAGE_SIZE;
            return new NearbyPlacePage(
                    List.copyOf(results.subList(0, Math.min(PAGE_SIZE, results.size()))),
                    hasMore ? page + 1 : null);
        } catch (DataAccessException exception) {
            throw new PlaceSearchUnavailableException("Map database lookup failed: " + exception.getClass().getSimpleName());
        }
    }

    public PlaceDetails details(String id) {
        Matcher matcher = id == null ? null : OSM_POI_ID.matcher(id);
        if (matcher == null || !matcher.matches()) {
            throw new InvalidPlaceSearchException("Place details support OpenStreetMap ids such as osm:n/123");
        }
        long osmId;
        try {
            osmId = Long.parseLong(matcher.group(2));
        } catch (NumberFormatException exception) {
            throw new InvalidPlaceSearchException("Invalid OpenStreetMap id");
        }
        String osmType = matcher.group(1).toUpperCase(Locale.ROOT);
        NearbyPlaceRepository.PoiTags tags;
        try {
            tags = repository.findPoiTags(osmType, osmId);
        } catch (DataAccessException exception) {
            throw new PlaceSearchUnavailableException("Map database lookup failed: " + exception.getClass().getSimpleName());
        }
        if (tags == null) return PlaceDetails.empty(id);
        // Photos always come from the media provider; its text is used only when OSM has no description.
        PlaceMediaProvider.Summary summary = media.summary(tags.wikipedia());

        String description = tags.description();
        String descriptionSource = description == null ? null : "OpenStreetMap";
        String descriptionUrl = null;
        if (description == null && summary != null && summary.text() != null) {
            description = summary.text();
            descriptionSource = media.sourceName();
            descriptionUrl = summary.url();
        }
        List<PlaceDetails.Photo> photos = media.photos(tags.wikipedia()).stream()
                .map(photo -> new PlaceDetails.Photo(photo.thumbnailUrl(), photo.fullUrl(), photo.caption(),
                        media.sourceName(), photo.pageUrl()))
                .toList();
        return new PlaceDetails(id, tags.openingHours(), description, descriptionSource, descriptionUrl, photos);
    }

}
