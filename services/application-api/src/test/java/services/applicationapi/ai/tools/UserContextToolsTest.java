package services.applicationapi.ai.tools;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ToolContext;
import services.applicationapi.ai.core.AiToolProvider;
import services.applicationapi.ai.tools.UserContextTools.QuestionPreference;
import services.applicationapi.ai.tools.UserContextTools.SelectedOption;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.dto.PreferencesResponse.Category;
import services.applicationapi.preferences.dto.PreferencesResponse.Option;
import services.applicationapi.preferences.dto.PreferencesResponse.Question;
import services.applicationapi.preferences.model.PreferenceSelectionMode;
import services.applicationapi.preferences.service.PreferencesService;

class UserContextToolsTest {

    private static final UUID USER_ID = UUID.fromString("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");

    private PreferencesService preferencesService;
    private UserContextTools tools;

    @BeforeEach
    void setUp() {
        preferencesService = mock(PreferencesService.class);
        tools = new UserContextTools(preferencesService);
    }

    @Test
    void returnsAllSelectedOptionsGroupedByQuestionWhenCategoryOmitted() {
        when(preferencesService.get(USER_ID)).thenReturn(samplePreferences(
                List.of("cultural_events.concerts", "cultural_events.theatre", "indoor_outdoor.outdoor")
        ));

        List<QuestionPreference> result = tools.getUserPreferences(null, contextWithUser(USER_ID));

        assertThat(result).hasSize(2);
        assertThat(result.get(0)).isEqualTo(new QuestionPreference(
                "cultural_events",
                "events",
                "Cultural Events",
                List.of(
                        new SelectedOption("cultural_events.concerts", "Concerts"),
                        new SelectedOption("cultural_events.theatre", "Theatre")
                )
        ));
        assertThat(result.get(1)).isEqualTo(new QuestionPreference(
                "indoor_outdoor",
                "atmosphere",
                "Indoor or Outdoor",
                List.of(new SelectedOption("indoor_outdoor.outdoor", "Outdoor"))
        ));
    }

    @Test
    void filtersByCategoryIdCaseInsensitively() {
        when(preferencesService.get(USER_ID)).thenReturn(samplePreferences(
                List.of("cultural_events.concerts", "indoor_outdoor.outdoor")
        ));

        List<QuestionPreference> result = tools.getUserPreferences("EVENTS", contextWithUser(USER_ID));

        assertThat(result).containsExactly(new QuestionPreference(
                "cultural_events",
                "events",
                "Cultural Events",
                List.of(new SelectedOption("cultural_events.concerts", "Concerts"))
        ));
    }

    @Test
    void returnsEmptyListForUnknownCategoryId() {
        when(preferencesService.get(USER_ID)).thenReturn(samplePreferences(
                List.of("cultural_events.concerts")
        ));

        List<QuestionPreference> result = tools.getUserPreferences("nonexistent", contextWithUser(USER_ID));

        assertThat(result).isEmpty();
    }

    @Test
    void returnsEmptyListWhenUserHasNoSelectedPreferences() {
        when(preferencesService.get(USER_ID)).thenReturn(samplePreferences(List.of()));

        List<QuestionPreference> result = tools.getUserPreferences(null, contextWithUser(USER_ID));

        assertThat(result).isEmpty();
    }

    @Test
    void failsSafelyWhenUserIdMissingFromToolContext() {
        assertThatThrownBy(() -> tools.getUserPreferences(null, null))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> tools.getUserPreferences(null, new ToolContext(Map.of())))
                .isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(preferencesService);
    }

    private static ToolContext contextWithUser(UUID userId) {
        return new ToolContext(Map.of(AiToolProvider.USER_ID_CONTEXT_KEY, userId));
    }

    private static PreferencesResponse samplePreferences(List<String> selectedIds) {
        return new PreferencesResponse(
                List.of(
                        new Category("events", "Events"),
                        new Category("atmosphere", "Atmosphere"),
                        new Category("budget", "Budget")
                ),
                List.of(
                        new Question(
                                "cultural_events",
                                "events",
                                "Cultural Events",
                                "Choose favorite events",
                                PreferenceSelectionMode.MULTIPLE,
                                List.of(
                                        new Option("cultural_events.concerts", "Concerts"),
                                        new Option("cultural_events.theatre", "Theatre"),
                                        new Option("cultural_events.sports", "Sports")
                                )
                        ),
                        new Question(
                                "indoor_outdoor",
                                "atmosphere",
                                "Indoor or Outdoor",
                                "Setting preference",
                                PreferenceSelectionMode.SINGLE,
                                List.of(
                                        new Option("indoor_outdoor.outdoor", "Outdoor"),
                                        new Option("indoor_outdoor.indoor", "Indoor")
                                )
                        ),
                        new Question(
                                "trip_budget",
                                "budget",
                                "Trip Budget",
                                "Budget range",
                                PreferenceSelectionMode.SINGLE,
                                List.of(new Option("trip_budget.low", "Low"))
                        )
                ),
                selectedIds
        );
    }
}
