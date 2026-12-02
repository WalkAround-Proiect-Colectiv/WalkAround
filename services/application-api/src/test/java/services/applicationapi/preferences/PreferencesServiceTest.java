package services.applicationapi.preferences;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.dto.UpdatePreferencesRequest;
import services.applicationapi.preferences.model.PreferenceOption;
import services.applicationapi.preferences.model.PreferenceQuestion;
import services.applicationapi.preferences.repository.PreferenceOptionRepository;
import services.applicationapi.preferences.repository.PreferenceQuestionRepository;
import services.applicationapi.preferences.service.PreferencesServiceImpl;
import services.applicationapi.user.model.User;
import services.applicationapi.user.model.UserPreferenceChoice;
import services.applicationapi.user.repository.UserPreferenceChoiceRepository;
import services.applicationapi.user.repository.UserRepository;

class PreferencesServiceTest {
    private PreferenceQuestionRepository questions;
    private PreferenceOptionRepository options;
    private UserPreferenceChoiceRepository choices;
    private UserRepository users;
    private PreferencesServiceImpl service;

    @BeforeEach
    void setup() {
        questions = mock(PreferenceQuestionRepository.class);
        options = mock(PreferenceOptionRepository.class);
        choices = mock(UserPreferenceChoiceRepository.class);
        users = mock(UserRepository.class);
        service = new PreferencesServiceImpl(questions, options, choices, users);
    }

    private static PreferenceQuestion question(String id, String title) {
        PreferenceQuestion q = mock(PreferenceQuestion.class);
        when(q.getId()).thenReturn(id);
        when(q.getTitle()).thenReturn(title);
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
    void getReturnsGroupedQuestionsAndSelectedOptions() {
        UUID userId = UUID.randomUUID();
        PreferenceQuestion pace = question("pace", "Travel pace");
        PreferenceOption relaxed = option("pace_relaxed", "pace", "Relaxed");
        PreferenceOption fast = option("pace_fast", "pace", "Fast");
        when(users.existsById(userId)).thenReturn(true);
        when(questions.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(pace));
        when(options.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(relaxed, fast));
        when(choices.findByIdUserIdOrderByIdOptionIdAsc(userId))
                .thenReturn(List.of(new UserPreferenceChoice(userId, "pace_relaxed")));

        PreferencesResponse response = service.get(userId);
        assertThat(response.questions()).hasSize(1);
        assertThat(response.questions().get(0).options()).hasSize(2);
        assertThat(response.selectedOptionIds()).containsExactly("pace_relaxed");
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
        PreferenceQuestion pace = question("pace", "Travel pace");
        PreferenceOption relaxed = option("pace_relaxed", "pace", "Relaxed");
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(questions.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(pace));
        when(options.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of(relaxed));

        assertThatThrownBy(() -> service.update(user.getId(), new UpdatePreferencesRequest(List.of("pace_relaxed", "pace_relaxed"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        assertThatThrownBy(() -> service.update(user.getId(), new UpdatePreferencesRequest(List.of("unknown_option"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        service.update(user.getId(), new UpdatePreferencesRequest(List.of("pace_relaxed")));
        verify(choices).deleteChoicesForUser(user.getId());
        verify(choices).saveAllAndFlush(anyList());
    }
}
