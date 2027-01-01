package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import services.applicationapi.events.recommendation.EventCategoryClassifier.IndoorOutdoorHint;

class EventCategoryClassifierTest {

    private final EventCategoryClassifier classifier = new EventCategoryClassifier();

    @Test
    void classifiesEnglishAndRomanianAccentedAndPlainCategories() {
        assertThat(classifier.classifyCategories("Evening Jazz Concert", null, "Filarmonica"))
                .containsExactly("cultural_events.concerts");
        assertThat(classifier.classifyCategories("Seară de teatru și comedie", "Piesă nouă", null))
                .containsExactly("cultural_events.theatre");
        assertThat(classifier.classifyCategories("Expoziție de artă contemporană", null, "Muzeul de Artă"))
                .containsExactly("cultural_events.museums_exhibitions");
        assertThat(classifier.classifyCategories("Proiectie film documentar", null, "Cinema Victoria"))
                .containsExactly("cultural_events.film");
        assertThat(classifier.classifyCategories("Zilele Orașului și Târg de Toamnă", null, null))
                .containsExactly("cultural_events.festivals");
        assertThat(classifier.classifyCategories("Degustare de vin și gastronomie", null, null))
                .containsExactly("cultural_events.food");
        assertThat(classifier.classifyCategories("Spectacol de balet și tango", null, null))
                .containsExactly("cultural_events.dance");
        assertThat(classifier.classifyCategories("Lansare de carte și seară de poezie", null, null))
                .containsExactly("cultural_events.literature");
        assertThat(classifier.classifyCategories("Maratonul Clujului", "Competiție de alergare", null))
                .containsExactly("cultural_events.sports");
    }

    @Test
    void classifiesMultiCategoryEvents() {
        Set<String> categories = classifier.classifyCategories(
                "Street Food & Jazz Festival",
                "Live music, wine tasting, and outdoor cinema",
                "Central Park"
        );

        assertThat(categories).containsExactlyInAnyOrder(
                "cultural_events.concerts",
                "cultural_events.film",
                "cultural_events.festivals",
                "cultural_events.food"
        );
    }

    @Test
    void returnsEmptySetForUnknownOrBlankMetadata() {
        assertThat(classifier.classifyCategories("Weekly Meetup", "Networking session", "Office Hub"))
                .isEmpty();
        assertThat(classifier.classifyCategories(null, "   ", null))
                .isEmpty();
    }

    @Test
    void classifiesIndoorAndOutdoorHintsConservatively() {
        assertThat(classifier.classifyIndoorOutdoor("Jazz Night", null, "Parcul Central"))
                .isEqualTo(IndoorOutdoorHint.OUTDOOR);
        assertThat(classifier.classifyIndoorOutdoor("City Marathon", null, "Piața Unirii"))
                .isEqualTo(IndoorOutdoorHint.OUTDOOR);

        assertThat(classifier.classifyIndoorOutdoor("Symphony Night", null, "Sala Polivalentă"))
                .isEqualTo(IndoorOutdoorHint.INDOOR);
        assertThat(classifier.classifyIndoorOutdoor("Indie Film", null, "Cinema Florin Piersic"))
                .isEqualTo(IndoorOutdoorHint.INDOOR);

        assertThat(classifier.classifyIndoorOutdoor("Community Meetup", null, "Coworking Hub"))
                .isEqualTo(IndoorOutdoorHint.UNKNOWN);
        assertThat(classifier.classifyIndoorOutdoor("Park & Hall Festival", null, null))
                .isEqualTo(IndoorOutdoorHint.UNKNOWN);
    }

    @Test
    void avoidsFalsePositivesForTarguBookingAndParcare() {
        assertThat(classifier.classifyCategories("Piesă de teatru", null, "Teatrul Național Târgu Mureș"))
                .containsExactly("cultural_events.theatre");
        assertThat(classifier.classifyCategories("Community Meetup", "Târgoviște", null))
                .isEmpty();
        assertThat(classifier.classifyCategories("Evening Meetup", "Online booking available", "Hub"))
                .isEmpty();
        assertThat(classifier.classifyCategories("Evening Meetup", "Book tickets now", "Hub"))
                .isEmpty();

        assertThat(classifier.classifyIndoorOutdoor("Evening Show", "Parcare gratuită", "Sala Polivalentă"))
                .isEqualTo(IndoorOutdoorHint.INDOOR);
        assertThat(classifier.classifyIndoorOutdoor("Community Meetup", "Parcare disponibilă", "Office Hub"))
                .isEqualTo(IndoorOutdoorHint.UNKNOWN);

        assertThat(classifier.classifyCategories("Târgul de Crăciun", null, null))
                .containsExactly("cultural_events.festivals");
        assertThat(classifier.classifyCategories("Book Fair", null, null))
                .containsExactlyInAnyOrder("cultural_events.festivals", "cultural_events.literature");
        assertThat(classifier.classifyCategories("Used Books Exchange", null, null))
                .containsExactly("cultural_events.literature");
        assertThat(classifier.classifyIndoorOutdoor("Picnic", null, "Parcul Central"))
                .isEqualTo(IndoorOutdoorHint.OUTDOOR);
    }

    @Test
    void formatsAndParsesCategoriesRoundTrip() {
        Set<String> categories = new LinkedHashSet<>(List.of("cultural_events.concerts", "cultural_events.food"));
        String formatted = EventCategoryClassifier.formatCategories(categories);

        assertThat(formatted).isEqualTo("cultural_events.concerts,cultural_events.food");
        assertThat(EventCategoryClassifier.parseCategories(formatted))
                .containsExactly("cultural_events.concerts", "cultural_events.food");
        assertThat(EventCategoryClassifier.formatCategories(Set.of())).isNull();
        assertThat(EventCategoryClassifier.parseCategories(null)).isEmpty();
    }
}
