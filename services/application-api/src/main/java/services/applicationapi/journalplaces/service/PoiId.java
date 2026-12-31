package services.applicationapi.journalplaces.service;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The id of an OpenStreetMap place as the map uses it: {@code osm:n/123} (node), {@code w} (way) or {@code r} (relation). */
public record PoiId(String osmType, long osmId) {

    private static final Pattern FORMAT = Pattern.compile("osm:([nwr])/([1-9][0-9]{0,18})");

    public static Optional<PoiId> parse(String value) {
        if (value == null) return Optional.empty();
        Matcher matcher = FORMAT.matcher(value);
        if (!matcher.matches()) return Optional.empty();
        try {
            return Optional.of(new PoiId(matcher.group(1).toUpperCase(Locale.ROOT), Long.parseLong(matcher.group(2))));
        } catch (NumberFormatException exception) {
            return Optional.empty();
        }
    }

    @Override
    public String toString() {
        return "osm:" + osmType.toLowerCase(Locale.ROOT) + "/" + osmId;
    }
}
