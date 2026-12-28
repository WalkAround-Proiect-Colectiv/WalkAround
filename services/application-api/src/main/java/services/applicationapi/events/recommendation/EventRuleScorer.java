package services.applicationapi.events.recommendation;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Component;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.recommendation.EventCategoryClassifier.IndoorOutdoorHint;
import services.applicationapi.events.service.EventListBuilder;

/**
 * Deterministic candidate filter, pre-scorer, and rule-based fallback ranker for event recommendations.
 */
@Component
public class EventRuleScorer {

    private static final String CULTURAL_PREFIX = "cultural_events.";
    private static final String INDOOR_PREF = "indoor_outdoor.indoor";
    private static final String OUTDOOR_PREF = "indoor_outdoor.outdoor";

    private static final double WEIGHT_PREFERENCE = 3.0;
    private static final double WEIGHT_ACTIVE_SAVE = 2.0;
    private static final double WEIGHT_PAST_SAVE = 1.0;
    private static final double WEIGHT_ALREADY_SAVED = 1.0;
    private static final double WEIGHT_VIEW = 0.5;
    private static final double MAX_VIEW_BOOST = 1.0;
    private static final double WEIGHT_INDOOR_OUTDOOR = 0.5;
    private static final double WEIGHT_SOONNESS = 0.2;
    private static final int MAX_REASON_LENGTH = 120;

    private static final Map<String, String> CATEGORY_LABELS = Map.of(
            "cultural_events.concerts", "concerts",
            "cultural_events.theatre", "theatre",
            "cultural_events.museums_exhibitions", "museums and exhibitions",
            "cultural_events.film", "film",
            "cultural_events.festivals", "festivals",
            "cultural_events.food", "food and culinary events",
            "cultural_events.dance", "dance",
            "cultural_events.literature", "literature",
            "cultural_events.sports", "sports"
    );

    public record UserSignals(
            Set<String> selectedPreferenceOptionIds,
            List<EventInterest> activeSaves,
            List<EventInteraction> interactions
    ) {
        public UserSignals {
            selectedPreferenceOptionIds = selectedPreferenceOptionIds == null
                    ? Set.of() : Set.copyOf(selectedPreferenceOptionIds);
            activeSaves = activeSaves == null ? List.of() : List.copyOf(activeSaves);
            interactions = interactions == null ? List.of() : List.copyOf(interactions);
        }
    }

    public record ScoredCandidate(
            CachedEvent event,
            Set<String> categories,
            IndoorOutdoorHint indoorOutdoorHint,
            boolean alreadySaved,
            double ruleScore,
            String ruleReason
    ) {
    }

    private final EventCategoryClassifier classifier;

    public EventRuleScorer(EventCategoryClassifier classifier) {
        this.classifier = Objects.requireNonNull(classifier, "classifier must not be null");
    }

    public List<ScoredCandidate> filterAndRank(
            List<CachedEvent> destinationEvents,
            String destinationLocalityKey,
            String destinationLocalityName,
            LocalDate fromDate,
            LocalDate untilDate,
            UserSignals signals,
            Instant now,
            ZoneId zone,
            int maxCandidates
    ) {
        if (destinationEvents == null || destinationEvents.isEmpty()) {
            return List.of();
        }
        UserSignals safeSignals = signals != null ? signals : new UserSignals(Set.of(), List.of(), List.of());
        PreparedSignals prepared = prepareSignals(destinationLocalityKey, safeSignals);
        int limit = Math.max(1, maxCandidates);

        return destinationEvents.stream()
                .filter(event -> !EventListBuilder.isPast(event.startsAt(), event.allDay(), now, zone))
                .filter(event -> isWithinDateRange(event, fromDate, untilDate, zone))
                .map(event -> scoreCandidate(event, destinationLocalityName, prepared, now))
                .sorted(Comparator
                        .comparingDouble(ScoredCandidate::ruleScore).reversed()
                        .thenComparing(c -> c.event().startsAt(), Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(c -> c.event().title(), Comparator.nullsLast(Comparator.naturalOrder())))
                .limit(limit)
                .toList();
    }

    private ScoredCandidate scoreCandidate(
            CachedEvent event,
            String destinationLocalityName,
            PreparedSignals prepared,
            Instant now
    ) {
        String venueName = resolveVenueName(event);
        Set<String> categories = classifier.classifyCategories(event.title(), event.description(), venueName);
        IndoorOutdoorHint hint = classifier.classifyIndoorOutdoor(event.title(), event.description(), venueName);
        boolean alreadySaved = prepared.destinationSavedKeys().contains(event.key());

        List<String> matchedPrefs = categories.stream()
                .filter(prepared.culturalPreferences()::contains)
                .toList();
        double preferenceScore = matchedPrefs.size() * WEIGHT_PREFERENCE;

        double activeSaveScore = normalizedCategoryScore(
                categories,
                prepared.activeSaveCountsExcluding(event.key()),
                WEIGHT_ACTIVE_SAVE
        );
        double pastSaveScore = normalizedCategoryScore(categories, prepared.pastSaveCounts(), WEIGHT_PAST_SAVE);
        double alreadySavedBonus = alreadySaved ? WEIGHT_ALREADY_SAVED : 0.0;
        double viewScore = Math.min(
                MAX_VIEW_BOOST,
                normalizedCategoryScore(categories, prepared.viewCounts(), WEIGHT_VIEW)
        );
        double indoorOutdoorScore = matchesIndoorOutdoor(prepared, hint) ? WEIGHT_INDOOR_OUTDOOR : 0.0;
        double soonnessScore = computeSoonnessScore(event.startsAt(), now);

        double totalScore = preferenceScore
                + activeSaveScore
                + pastSaveScore
                + alreadySavedBonus
                + viewScore
                + indoorOutdoorScore
                + soonnessScore;

        String reason = buildReason(
                alreadySaved,
                matchedPrefs,
                activeSaveScore,
                pastSaveScore,
                viewScore,
                indoorOutdoorScore,
                destinationLocalityName
        );

        return new ScoredCandidate(event, categories, hint, alreadySaved, totalScore, reason);
    }

    private PreparedSignals prepareSignals(String destinationLocalityKey, UserSignals signals) {
        Set<String> culturalPrefs = new LinkedHashSet<>();
        boolean prefersIndoor = false;
        boolean prefersOutdoor = false;
        for (String optionId : signals.selectedPreferenceOptionIds()) {
            if (optionId == null) {
                continue;
            }
            if (optionId.startsWith(CULTURAL_PREFIX)) {
                culturalPrefs.add(optionId);
            } else if (INDOOR_PREF.equals(optionId)) {
                prefersIndoor = true;
            } else if (OUTDOOR_PREF.equals(optionId)) {
                prefersOutdoor = true;
            }
        }

        Map<String, Set<String>> interactionSavedCategoriesByKey = new HashMap<>();
        for (EventInteraction interaction : signals.interactions()) {
            if (interaction.getInteractionType() == EventInteractionType.SAVED
                    && interaction.getCategories() != null
                    && !interaction.getCategories().isBlank()) {
                interactionSavedCategoriesByKey.putIfAbsent(
                        interaction.getEventKey(),
                        EventCategoryClassifier.parseCategories(interaction.getCategories())
                );
            }
        }

        Set<String> destinationSavedKeys = new LinkedHashSet<>();
        Set<String> allActiveSavedKeys = new LinkedHashSet<>();
        Map<String, Set<String>> activeSaveCategoriesByKey = new LinkedHashMap<>();

        for (EventInterest interest : signals.activeSaves()) {
            String key = interest.getEventKey();
            allActiveSavedKeys.add(key);
            if (destinationLocalityKey != null && destinationLocalityKey.equals(interest.getLocalityKey())) {
                destinationSavedKeys.add(key);
            }
            Set<String> cats = interactionSavedCategoriesByKey.get(key);
            if (cats == null || cats.isEmpty()) {
                cats = classifier.classifyCategories(
                        interest.getTitle(),
                        interest.getDescription(),
                        interest.getVenueName()
                );
            }
            activeSaveCategoriesByKey.put(key, cats);
        }

        Map<String, Set<String>> pastSavedCategoriesByKey = new LinkedHashMap<>();
        Map<String, Integer> viewCounts = new HashMap<>();

        for (EventInteraction interaction : signals.interactions()) {
            EventInteractionType type = interaction.getInteractionType();
            if (type == EventInteractionType.VIEWED) {
                for (String cat : EventCategoryClassifier.parseCategories(interaction.getCategories())) {
                    viewCounts.merge(cat, 1, Integer::sum);
                }
            } else if ((type == EventInteractionType.SAVED || type == EventInteractionType.UNSAVED)
                    && !allActiveSavedKeys.contains(interaction.getEventKey())) {
                Set<String> cats = EventCategoryClassifier.parseCategories(interaction.getCategories());
                if (!cats.isEmpty()) {
                    pastSavedCategoriesByKey.putIfAbsent(interaction.getEventKey(), cats);
                }
            }
        }

        Map<String, Integer> pastSaveCounts = new HashMap<>();
        for (Set<String> cats : pastSavedCategoriesByKey.values()) {
            for (String cat : cats) {
                pastSaveCounts.merge(cat, 1, Integer::sum);
            }
        }

        return new PreparedSignals(
                Set.copyOf(culturalPrefs),
                prefersIndoor,
                prefersOutdoor,
                Set.copyOf(destinationSavedKeys),
                activeSaveCategoriesByKey,
                pastSaveCounts,
                viewCounts
        );
    }

    private static boolean isWithinDateRange(
            CachedEvent event,
            LocalDate fromDate,
            LocalDate untilDate,
            ZoneId zone
    ) {
        if (fromDate == null && untilDate == null) {
            return true;
        }
        if (event.startsAt() == null) {
            return false;
        }
        LocalDate eventDate = LocalDate.ofInstant(event.startsAt(), zone);
        if (fromDate != null && eventDate.isBefore(fromDate)) {
            return false;
        }
        return untilDate == null || !eventDate.isAfter(untilDate);
    }

    private static double normalizedCategoryScore(
            Set<String> candidateCategories,
            Map<String, Integer> categoryCounts,
            double weight
    ) {
        if (candidateCategories.isEmpty() || categoryCounts.isEmpty()) {
            return 0.0;
        }
        int maxCount = categoryCounts.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        if (maxCount <= 0) {
            return 0.0;
        }
        double score = 0.0;
        for (String category : candidateCategories) {
            int count = categoryCounts.getOrDefault(category, 0);
            if (count > 0) {
                score += weight * ((double) count / maxCount);
            }
        }
        return score;
    }

    private static boolean matchesIndoorOutdoor(PreparedSignals prepared, IndoorOutdoorHint hint) {
        if (hint == IndoorOutdoorHint.INDOOR && prepared.prefersIndoor()) {
            return true;
        }
        return hint == IndoorOutdoorHint.OUTDOOR && prepared.prefersOutdoor();
    }

    private static double computeSoonnessScore(Instant startsAt, Instant now) {
        if (startsAt == null || now == null) {
            return 0.0;
        }
        long minutesUntil = Math.max(0L, Duration.between(now, startsAt).toMinutes());
        double daysUntil = minutesUntil / 1440.0;
        return WEIGHT_SOONNESS * Math.max(0.0, 1.0 - (daysUntil / 30.0));
    }

    private static String resolveVenueName(CachedEvent event) {
        if (event.venueName() != null && !event.venueName().isBlank()) {
            return event.venueName();
        }
        return event.venue() != null ? event.venue().name() : null;
    }

    private static String buildReason(
            boolean alreadySaved,
            List<String> matchedPrefs,
            double activeSaveScore,
            double pastSaveScore,
            double viewScore,
            double indoorOutdoorScore,
            String localityName
    ) {
        String reason;
        if (alreadySaved) {
            reason = "You saved this event";
        } else if (!matchedPrefs.isEmpty()) {
            String label = CATEGORY_LABELS.getOrDefault(matchedPrefs.getFirst(), "similar events");
            reason = "Matches your interest in " + label;
        } else if (activeSaveScore > 0.0) {
            reason = "Similar to events you saved";
        } else if (pastSaveScore > 0.0) {
            reason = "Similar to events you previously saved";
        } else if (viewScore > 0.0) {
            reason = "Based on events you viewed";
        } else if (indoorOutdoorScore > 0.0) {
            reason = "Matches your indoor/outdoor preference";
        } else if (localityName != null && !localityName.isBlank()) {
            reason = "Upcoming in " + localityName;
        } else {
            reason = "Upcoming event";
        }
        return reason.length() <= MAX_REASON_LENGTH ? reason : reason.substring(0, MAX_REASON_LENGTH);
    }

    private record PreparedSignals(
            Set<String> culturalPreferences,
            boolean prefersIndoor,
            boolean prefersOutdoor,
            Set<String> destinationSavedKeys,
            Map<String, Set<String>> activeSaveCategoriesByKey,
            Map<String, Integer> pastSaveCounts,
            Map<String, Integer> viewCounts
    ) {
        Map<String, Integer> activeSaveCountsExcluding(String excludedEventKey) {
            if (activeSaveCategoriesByKey.isEmpty()) {
                return Map.of();
            }
            Map<String, Integer> counts = new HashMap<>();
            for (Map.Entry<String, Set<String>> entry : activeSaveCategoriesByKey.entrySet()) {
                if (entry.getKey().equals(excludedEventKey)) {
                    continue;
                }
                for (String cat : entry.getValue()) {
                    counts.merge(cat, 1, Integer::sum);
                }
            }
            return counts;
        }
    }
}
