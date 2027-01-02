package services.applicationapi.preferences;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.dto.UpdatePreferencesRequest;
import services.applicationapi.preferences.events.UserPreferencesUpdatedEvent;
import services.applicationapi.preferences.model.PreferenceCategory;
import services.applicationapi.preferences.model.PreferenceOption;
import services.applicationapi.preferences.model.PreferenceQuestion;
import services.applicationapi.preferences.model.PreferenceSelectionMode;
import services.applicationapi.preferences.repository.PreferenceCategoryRepository;
import services.applicationapi.preferences.repository.PreferenceOptionRepository;
import services.applicationapi.preferences.repository.PreferenceQuestionRepository;
import services.applicationapi.preferences.service.PreferencesServiceImpl;
import services.applicationapi.user.model.User;
import services.applicationapi.user.model.UserPreferenceChoice;
import services.applicationapi.user.repository.UserPreferenceChoiceRepository;
import services.applicationapi.user.repository.UserRepository;

class PreferencesServiceTest {
    private PreferenceCategoryRepository categories;
    private PreferenceQuestionRepository questions;
    private PreferenceOptionRepository options;
    private UserPreferenceChoiceRepository choices;
    private UserRepository users;
    private ApplicationEventPublisher eventPublisher;
    private PreferencesServiceImpl service;

    @BeforeEach
    void setup() {
        categories = mock(PreferenceCategoryRepository.class);
        questions = mock(PreferenceQuestionRepository.class);
        options = mock(PreferenceOptionRepository.class);
        choices = mock(UserPreferenceChoiceRepository.class);
        users = mock(UserRepository.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        service = new PreferencesServiceImpl(categories, questions, options, choices, users, eventPublisher);
    }

    private static PreferenceCategory category(String id, String title, int displayOrder) {
        PreferenceCategory c = mock(PreferenceCategory.class);
        when(c.getId()).thenReturn(id);
        when(c.getTitle()).thenReturn(title);
        when(c.getDisplayOrder()).thenReturn(displayOrder);
        return c;
    }

    private static PreferenceQuestion question(String id, String categoryId, String title,
                                               PreferenceSelectionMode selectionMode, int displayOrder) {
        PreferenceQuestion q = mock(PreferenceQuestion.class);
        when(q.getId()).thenReturn(id);
        when(q.getCategoryId()).thenReturn(categoryId);
        when(q.getTitle()).thenReturn(title);
        when(q.getDescription()).thenReturn(null);
        when(q.getSelectionMode()).thenReturn(selectionMode);
        when(q.getDisplayOrder()).thenReturn(displayOrder);
        return q;
    }

    private static PreferenceOption option(String id, String questionId, String label) {
        PreferenceOption o = mock(PreferenceOption.class);
        when(o.getId()).thenReturn(id);
        when(o.getQuestionId()).thenReturn(questionId);
        when(o.getLabel()).thenReturn(label);
        return o;
    }

    @Test
    void getReturnsOrderedCategoriesQuestionsAndSelectedOptions() {
        UUID userId = UUID.randomUUID();
        PreferenceCategory trips = category("trips", "Trips & travel planning", 1);
        PreferenceCategory activities = category("activities", "Activities & sightseeing", 2);
        PreferenceQuestion hobbies = question("hobbies", "activities", "Which activities do you enjoy?",
                PreferenceSelectionMode.MULTIPLE, 1);
        PreferenceQuestion budget = question("trip_budget", "trips", "What is your usual travel budget?",
                PreferenceSelectionMode.SINGLE, 1);
        PreferenceOption relaxed = option("hobbies.walking", "hobbies", "Walking & exploring");
        PreferenceOption budgetOpt = option("trip_budget.budget", "trip_budget", "Budget / economy");
        when(users.existsById(userId)).thenReturn(true);
        when(categories.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(trips, activities));
        when(questions.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(hobbies, budget));
        when(options.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(relaxed, budgetOpt));
        when(choices.findByIdUserIdOrderByIdOptionIdAsc(userId))
                .thenReturn(List.of(new UserPreferenceChoice(userId, "hobbies.walking")));

        PreferencesResponse response = service.get(userId);
        assertThat(response.categories()).extracting(PreferencesResponse.Category::id)
                .containsExactly("trips", "activities");
        assertThat(response.questions()).extracting(PreferencesResponse.Question::id)
                .containsExactly("trip_budget", "hobbies");
        assertThat(response.questions().get(0).categoryId()).isEqualTo("trips");
        assertThat(response.questions().get(0).selectionMode()).isEqualTo(PreferenceSelectionMode.SINGLE);
        assertThat(response.questions().get(1).selectionMode()).isEqualTo(PreferenceSelectionMode.MULTIPLE);
        assertThat(response.selectedOptionIds()).containsExactly("hobbies.walking");
    }

    @Test
    void getThrows404ForMissingUser() {
        UUID missing = UUID.randomUUID();
        when(users.existsById(missing)).thenReturn(false);

        assertThatThrownBy(() -> service.get(missing))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void updateReplacesChoicesAndRejectsDuplicatesOrUnknownOptionIds() {
        User user = new User("Alex", "Pop", null);
        PreferenceCategory trips = category("trips", "Trips", 1);
        PreferenceQuestion pace = question("pace", "trips", "Travel pace", PreferenceSelectionMode.MULTIPLE, 1);
        PreferenceOption relaxed = option("pace.relaxed", "pace", "Relaxed");
        PreferenceOption fast = option("pace.fast", "pace", "Fast");
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(categories.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(trips));
        when(questions.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(pace));
        when(options.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(relaxed, fast));

        assertThatThrownBy(() -> service.update(user.getId(), new UpdatePreferencesRequest(List.of("pace.relaxed", "pace.relaxed"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        assertThatThrownBy(() -> service.update(user.getId(), new UpdatePreferencesRequest(List.of("unknown_option"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        verify(choices, never()).deleteChoicesForUser(user.getId());
        verify(eventPublisher, never()).publishEvent(any());

        service.update(user.getId(), new UpdatePreferencesRequest(List.of("pace.relaxed", "pace.fast")));
        verify(choices).deleteChoicesForUser(user.getId());
        verify(choices).saveAllAndFlush(anyList());
        verify(eventPublisher).publishEvent(new UserPreferencesUpdatedEvent(user.getId()));
    }

    @Test
    void updateRejectsMultipleSelectionsForSingleSelectQuestionAndAcceptsSingle() {
        User user = new User("Alex", "Pop", null);
        PreferenceCategory trips = category("trips", "Trips", 1);
        PreferenceQuestion budget = question("trip_budget", "trips", "What is your usual travel budget?",
                PreferenceSelectionMode.SINGLE, 1);
        PreferenceOption optBudget = option("trip_budget.budget", "trip_budget", "Budget / economy");
        PreferenceOption optComfort = option("trip_budget.comfort", "trip_budget", "Comfort / upscale");
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(categories.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(trips));
        when(questions.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(budget));
        when(options.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(optBudget, optComfort));

        assertThatThrownBy(() -> service.update(user.getId(),
                new UpdatePreferencesRequest(List.of("trip_budget.budget", "trip_budget.comfort"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        verify(choices, never()).deleteChoicesForUser(user.getId());
        verify(eventPublisher, never()).publishEvent(any());

        service.update(user.getId(), new UpdatePreferencesRequest(List.of("trip_budget.budget")));
        verify(choices).deleteChoicesForUser(user.getId());
        verify(choices).saveAllAndFlush(anyList());
        verify(eventPublisher).publishEvent(new UserPreferencesUpdatedEvent(user.getId()));
    }
}
