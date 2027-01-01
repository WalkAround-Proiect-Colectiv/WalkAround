package services.applicationapi.events.recommendation;

import java.text.Normalizer;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Classifies free-text event metadata into {@code cultural_events.*} preference option IDs
 * and a conservative indoor/outdoor hint.
 */
@Component
public class EventCategoryClassifier {

    public enum IndoorOutdoorHint {
        OUTDOOR,
        INDOOR,
        UNKNOWN
    }

    private static final int MAX_FORMATTED_CATEGORIES_LENGTH = 300;

    private static final Map<String, Pattern> CATEGORY_PATTERNS = buildCategoryPatterns();

    private static final Pattern OUTDOOR_PATTERN = Pattern.compile(
            "\\b(park|parc(?:ul|ului|uri|urile|urilor)?|square|piata|stadium|stadion\\w*|open[- ]air|aer liber|outdoor|garden|gradin\\w*|amphitheat\\w*|amfiteatru|beach|plaj\\w*|marathon|maraton\\w*|street food)\\b"
    );

    private static final Pattern INDOOR_PATTERN = Pattern.compile(
            "\\b(hall|sala|theatre|theater|teatru|cinema|museum|muzeu\\w*|gallery|galerie|club|auditorium|filarmonic\\w*|philharmonic|opera|library|bibliotec\\w*|indoor|casa de cultura|palatul culturii|centrul cultural)\\b"
    );

    public Set<String> classifyCategories(String title, String description, String venue) {
        String combined = normalize(joinNonNull(title, description, venue));
        if (combined.isEmpty()) {
            return Set.of();
        }
        Set<String> matched = new LinkedHashSet<>();
        for (Map.Entry<String, Pattern> entry : CATEGORY_PATTERNS.entrySet()) {
            if (entry.getValue().matcher(combined).find()) {
                matched.add(entry.getKey());
            }
        }
        return Collections.unmodifiableSet(matched);
    }

    public IndoorOutdoorHint classifyIndoorOutdoor(String title, String description, String venue) {
        IndoorOutdoorHint venueHint = classifyIndoorOutdoorText(venue);
        if (venueHint != IndoorOutdoorHint.UNKNOWN) {
            return venueHint;
        }
        return classifyIndoorOutdoorText(joinNonNull(title, description));
    }

    public static String formatCategories(Set<String> categories) {
        if (categories == null || categories.isEmpty()) {
            return null;
        }
        String joined = String.join(",", categories);
        if (joined.length() <= MAX_FORMATTED_CATEGORIES_LENGTH) {
            return joined;
        }
        int cut = joined.lastIndexOf(',', MAX_FORMATTED_CATEGORIES_LENGTH);
        return cut > 0 ? joined.substring(0, cut) : joined.substring(0, MAX_FORMATTED_CATEGORIES_LENGTH);
    }

    public static Set<String> parseCategories(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        Set<String> parsed = new LinkedHashSet<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                parsed.add(trimmed);
            }
        }
        return Collections.unmodifiableSet(parsed);
    }

    private static IndoorOutdoorHint classifyIndoorOutdoorText(String value) {
        String text = normalize(value);
        if (text.isEmpty()) {
            return IndoorOutdoorHint.UNKNOWN;
        }
        boolean outdoor = OUTDOOR_PATTERN.matcher(text).find();
        boolean indoor = INDOOR_PATTERN.matcher(text).find();
        if (outdoor && !indoor) {
            return IndoorOutdoorHint.OUTDOOR;
        }
        if (indoor && !outdoor) {
            return IndoorOutdoorHint.INDOOR;
        }
        return IndoorOutdoorHint.UNKNOWN;
    }

    private static String joinNonNull(String... values) {
        StringBuilder sb = new StringBuilder();
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                if (!sb.isEmpty()) {
                    sb.append(' ');
                }
                sb.append(value);
            }
        }
        return sb.toString();
    }

    private static String normalize(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .trim();
    }

    private static Map<String, Pattern> buildCategoryPatterns() {
        Map<String, Pattern> patterns = new LinkedHashMap<>();
        patterns.put("cultural_events.concerts", Pattern.compile(
                "\\b(concert\\w*|live music|muzica live|jazz|rock|symphon\\w*|simfonic\\w*|orchestr\\w*|dj|recital\\w*|acoustic)\\b"
        ));
        patterns.put("cultural_events.theatre", Pattern.compile(
                "\\b(theatre|theater|teatru\\w*|teatral\\w*|play|piesa|opera|operet\\w*|drama|comedy|comedie|stand[- ]?up)\\b"
        ));
        patterns.put("cultural_events.museums_exhibitions", Pattern.compile(
                "\\b(museum\\w*|muzeu\\w*|exhibition\\w*|expoziti\\w*|gallery|galerie|vernisaj\\w*|art)\\b"
        ));
        patterns.put("cultural_events.film", Pattern.compile(
                "\\b(film\\w*|cinema|movie\\w*|screening\\w*|proiecti\\w*|documentar\\w*)\\b"
        ));
        patterns.put("cultural_events.festivals", Pattern.compile(
                "\\b(festival\\w*|fair|targ(?:ul|ului|uri|urile|urilor)?|carnival|carnaval|zilele orasului)\\b"
        ));
        patterns.put("cultural_events.food", Pattern.compile(
                "\\b(food|gastronomi\\w*|wine|vin|vinuri|beer|bere|culinar\\w*|street food|tasting|degustar\\w*)\\b"
        ));
        patterns.put("cultural_events.dance", Pattern.compile(
                "\\b(dance|dans\\w*|ballet|balet|tango|salsa)\\b"
        ));
        patterns.put("cultural_events.literature", Pattern.compile(
                "\\b(literature|literar\\w*|books|book\\s+(?:fair|club|launch|reading|signing|festival|presentation)|carte|carti|poetry|poezie|reading|lectur\\w*|lansare)\\b"
        ));
        patterns.put("cultural_events.sports", Pattern.compile(
                "\\b(sport\\w*|football|fotbal|basketball|baschet|tennis|tenis|marathon|maraton\\w*|cycling|ciclism|running|alergare|handball|handbal|volleyball|volei|rugby|triathlon|triatlon)\\b"
        ));
        return Collections.unmodifiableMap(patterns);
    }
}
