package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;
import services.applicationapi.events.recommendation.EventRuleScorer.UserSignals;
import services.applicationapi.user.model.User;

class EventRuleScorerTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final String DEST_KEY = "RO/cluj/cluj-napoca";
    private static final String OTHER_KEY = "RO/sibiu/sibiu";
    private static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");
    private static final Instant NOW = Instant.parse("2026-12-28T10:00:00Z");

    private final EventRuleScorer scorer = new EventRuleScorer(new EventCategoryClassifier());

    @Test
    void ordersPreferenceAboveActiveSaveAbovePastSaveAboveView() {
        CachedEvent prefEvent = event("e-pref", "Jazz Concert", NOW.plusSeconds(86400 * 5L), "Club");
        CachedEvent activeSaveMatch = event("e-active", "Theatre Night", NOW.plusSeconds(86400 * 5L), "Hall");
        CachedEvent pastSaveMatch = event("e-past", "Poetry Reading", NOW.plusSeconds(86400 * 5L), "Cafe");
        CachedEvent viewMatch = event("e-view", "City Marathon", NOW.plusSeconds(86400 * 5L), "Square");

        User user = mock(User.class);
        EventInterest otherTownSave = new EventInterest(
                user, "saved-other", OTHER_KEY,
                new EventSnapshot("Drama Play", NOW.plusSeconds(86400), false, null, "Teatru", null, null, null, null, null),
                NOW
        );
        List<EventInteraction> interactions = List.of(
                new EventInteraction(USER_ID, "unsaved-1", OTHER_KEY, EventInteractionType.UNSAVED,
                        "cultural_events.literature", "Book Fair", NOW.minusSeconds(3600)),
                new EventInteraction(USER_ID, "viewed-1", OTHER_KEY, EventInteractionType.VIEWED,
                        "cultural_events.sports", "Football Match", NOW.minusSeconds(1800))
        );

        UserSignals signals = new UserSignals(
                Set.of("cultural_events.concerts"),
                List.of(otherTownSave),
                interactions
        );

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(viewMatch, pastSaveMatch, activeSaveMatch, prefEvent),
                DEST_KEY, "Cluj-Napoca", null, null, signals, NOW, ZONE, 10
        );

        assertThat(ranked).extracting(c -> c.event().key())
                .containsExactly("e-pref", "e-active", "e-past", "e-view");
        assertThat(ranked.get(0).ruleReason()).isEqualTo("Matches your interest in concerts");
        assertThat(ranked.get(1).ruleReason()).isEqualTo("Similar to events you saved");
        assertThat(ranked.get(2).ruleReason()).isEqualTo("Similar to events you previously saved");
        assertThat(ranked.get(3).ruleReason()).isEqualTo("Based on events you viewed");
    }

    @Test
    void capsViewContributionAtOnePointZeroEvenWithFiftyViews() {
        CachedEvent multiCategoryEvent = event(
                "e-multi",
                "Street Food, Jazz Concert, Film & Dance Festival",
                NOW.plusSeconds(86400 * 10L),
                "Hub"
        );
        CachedEvent preferenceEvent = event(
                "e-pref",
                "Poetry Reading",
                NOW.plusSeconds(86400 * 10L),
                "Hub"
        );

        List<EventInteraction> manyViews = new ArrayList<>();
        for (int i = 0; i < 50; i++) {
            manyViews.add(new EventInteraction(
                    USER_ID,
                    "v-" + i,
                    DEST_KEY,
                    EventInteractionType.VIEWED,
                    "cultural_events.concerts,cultural_events.food,cultural_events.film,cultural_events.dance,cultural_events.festivals",
                    "Viewed " + i,
                    NOW.minusSeconds(60L * (i + 1))
            ));
        }

        UserSignals signals = new UserSignals(Set.of("cultural_events.literature"), List.of(), manyViews);
        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(multiCategoryEvent, preferenceEvent),
                DEST_KEY, "Cluj-Napoca", null, null, signals, NOW, ZONE, 10
        );

        assertThat(ranked.get(0).event().key()).isEqualTo("e-pref");
        assertThat(ranked.get(1).ruleScore()).isLessThan(1.25);
    }

    @Test
    void coldStartSortsBySoonnessWithNeutralReason() {
        CachedEvent later = event("e-later", "Community Meetup", NOW.plusSeconds(86400 * 10L), "Hub");
        CachedEvent sooner = event("e-sooner", "Morning Coffee", NOW.plusSeconds(3600), "Hub");

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(later, sooner),
                DEST_KEY, "Cluj-Napoca", null, null, new UserSignals(Set.of(), List.of(), List.of()), NOW, ZONE, 10
        );

        assertThat(ranked).extracting(c -> c.event().key()).containsExactly("e-sooner", "e-later");
        assertThat(ranked.get(0).ruleReason()).isEqualTo("Upcoming in Cluj-Napoca");
    }

    @Test
    void filtersPastEventsAndTripDateRange() {
        CachedEvent past = event("e-past", "Past Concert", NOW.minusSeconds(86400), "Club");
        CachedEvent beforeWindow = event("e-before", "Early Concert", Instant.parse("2026-12-28T18:00:00Z"), "Club");
        CachedEvent inWindow = event("e-in", "Target Concert", Instant.parse("2026-12-30T18:00:00Z"), "Club");
        CachedEvent afterWindow = event("e-after", "Late Concert", Instant.parse("2027-01-03T18:00:00Z"), "Club");

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(past, beforeWindow, inWindow, afterWindow),
                DEST_KEY, "Cluj-Napoca",
                LocalDate.of(2026, 12, 29), LocalDate.of(2027, 1, 1),
                new UserSignals(Set.of(), List.of(), List.of()), NOW, ZONE, 10
        );

        assertThat(ranked).extracting(c -> c.event().key()).containsExactly("e-in");
    }

    @Test
    void includesDestinationSavedEventWithoutSelfDoubleCounting() {
        CachedEvent savedDest = event("e-saved-dest", "Jazz Concert", NOW.plusSeconds(86400 * 5L), "Club");
        CachedEvent otherConcert = event("e-other-concert", "Rock Concert", NOW.plusSeconds(86400 * 5L), "Club");

        User user = mock(User.class);
        EventInterest destSave = new EventInterest(
                user, "e-saved-dest", DEST_KEY,
                new EventSnapshot("Jazz Concert", NOW.plusSeconds(86400 * 5L), false, null, "Club", null, null, null, null, null),
                NOW
        );
        EventInterest otherTownSave = new EventInterest(
                user, "e-other-town", OTHER_KEY,
                new EventSnapshot("Indie Concert", NOW.plusSeconds(86400 * 5L), false, null, "Club", null, null, null, null, null),
                NOW
        );

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(otherConcert, savedDest),
                DEST_KEY, "Cluj-Napoca", null, null,
                new UserSignals(Set.of(), List.of(destSave, otherTownSave), List.of()),
                NOW, ZONE, 10
        );

        assertThat(ranked).hasSize(2);
        assertThat(ranked.get(0).event().key()).isEqualTo("e-saved-dest");
        assertThat(ranked.get(0).alreadySaved()).isTrue();
        assertThat(ranked.get(0).ruleReason()).isEqualTo("You saved this event");
        // Both get +2.0 active save affinity from e-other-town (e-saved-dest does NOT double-count itself),
        // and e-saved-dest gets +1.0 alreadySaved bonus -> difference is ~1.0.
        assertThat(ranked.get(0).ruleScore() - ranked.get(1).ruleScore()).isCloseTo(1.0, org.assertj.core.data.Offset.offset(0.01));
    }

    @Test
    void marksEventSavedUnderNearbyLocalityAsAlreadySavedWithoutSelfDoubleCounting() {
        CachedEvent sharedEvent = event("e-shared-key", "Jazz Concert", NOW.plusSeconds(86400 * 5L), "Club");
        CachedEvent otherConcert = event("e-other-concert", "Rock Concert", NOW.plusSeconds(86400 * 5L), "Club");

        User user = mock(User.class);
        EventInterest florestiSave = new EventInterest(
                user, "e-shared-key", "RO/cluj/floresti",
                new EventSnapshot("Jazz Concert", NOW.plusSeconds(86400 * 5L), false, null, "Club", null, null, null, null, null),
                NOW
        );
        EventInterest sibiuSave = new EventInterest(
                user, "e-other-town", OTHER_KEY,
                new EventSnapshot("Indie Concert", NOW.plusSeconds(86400 * 5L), false, null, "Club", null, null, null, null, null),
                NOW
        );

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(otherConcert, sharedEvent),
                DEST_KEY, "Cluj-Napoca", null, null,
                new UserSignals(Set.of(), List.of(florestiSave, sibiuSave), List.of()),
                NOW, ZONE, 10
        );

        assertThat(ranked).hasSize(2);
        assertThat(ranked.get(0).event().key()).isEqualTo("e-shared-key");
        assertThat(ranked.get(0).alreadySaved()).isTrue();
        assertThat(ranked.get(0).ruleReason()).isEqualTo("You saved this event");
        assertThat(ranked.get(0).ruleScore() - ranked.get(1).ruleScore()).isCloseTo(1.0, org.assertj.core.data.Offset.offset(0.01));
        assertThat(ranked).extracting(c -> c.event().key()).doesNotContain("e-other-town");
    }

    @Test
    void appliesIndoorOutdoorTieBreakerAndCapsMaxCandidates() {
        CachedEvent outdoor = event("e-outdoor", "Evening Meetup", NOW.plusSeconds(86400 * 5L), "Parcul Central");
        CachedEvent indoor = event("e-indoor", "Evening Meetup", NOW.plusSeconds(86400 * 5L), "Sala Polivalentă");

        List<ScoredCandidate> ranked = scorer.filterAndRank(
                List.of(outdoor, indoor),
                DEST_KEY, "Cluj-Napoca", null, null,
                new UserSignals(Set.of("indoor_outdoor.indoor"), List.of(), List.of()),
                NOW, ZONE, 1
        );

        assertThat(ranked).hasSize(1);
        assertThat(ranked.get(0).event().key()).isEqualTo("e-indoor");
        assertThat(ranked.get(0).ruleReason()).isEqualTo("Matches your indoor/outdoor preference");
    }

    private static CachedEvent event(String key, String title, Instant startsAt, String venueName) {
        return new CachedEvent(
                key, title, startsAt, false, null, venueName, null, null,
                List.of(), null, null, null, null, null, null, null
        );
    }
}
