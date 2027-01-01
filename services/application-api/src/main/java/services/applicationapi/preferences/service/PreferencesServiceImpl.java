package services.applicationapi.preferences.service;

import java.util.*;
import java.util.stream.Collectors;
import org.slf4j.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.preferences.dto.*;
import services.applicationapi.preferences.events.UserPreferencesUpdatedEvent;
import services.applicationapi.preferences.model.PreferenceCategory;
import services.applicationapi.preferences.model.PreferenceOption;
import services.applicationapi.preferences.model.PreferenceQuestion;
import services.applicationapi.preferences.model.PreferenceSelectionMode;
import services.applicationapi.preferences.repository.*;
import services.applicationapi.user.model.UserPreferenceChoice;
import services.applicationapi.user.repository.*;

@Service
public class PreferencesServiceImpl implements PreferencesService {
    private static final Logger log = LoggerFactory.getLogger(PreferencesServiceImpl.class);
    private final PreferenceCategoryRepository categories;
    private final PreferenceQuestionRepository questions;
    private final PreferenceOptionRepository options;
    private final UserPreferenceChoiceRepository choices;
    private final UserRepository users;
    private final ApplicationEventPublisher eventPublisher;

    public PreferencesServiceImpl(PreferenceCategoryRepository categories,
                                  PreferenceQuestionRepository questions,
                                  PreferenceOptionRepository options,
                                  UserPreferenceChoiceRepository choices,
                                  UserRepository users,
                                  ApplicationEventPublisher eventPublisher) {
        this.categories = categories;
        this.questions = questions;
        this.options = options;
        this.choices = choices;
        this.users = users;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional(readOnly = true)
    public PreferencesResponse get(UUID userId) {
        if (!users.existsById(userId)) throw missingUser();
        return response(userId, questions.findAllByOrderByDisplayOrderAscIdAsc(),
                options.findAllByOrderByDisplayOrderAscIdAsc());
    }

    @Override
    @Transactional
    public PreferencesResponse update(UUID userId, UpdatePreferencesRequest request) {
        // Serialize replacements for the same user so two requests cannot combine their selections.
        users.findForUpdate(userId).orElseThrow(this::missingUser);
        var catalog = options.findAllByOrderByDisplayOrderAscIdAsc();
        Set<String> selected = new HashSet<>(request.selectedOptionIds());
        Map<String, String> optionToQuestion = catalog.stream()
                .collect(Collectors.toMap(PreferenceOption::getId, PreferenceOption::getQuestionId));
        if (selected.size() != request.selectedOptionIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select each option only once");
        }
        if (!optionToQuestion.keySet().containsAll(selected)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose only the available preference options");
        }
        var questionList = questions.findAllByOrderByDisplayOrderAscIdAsc();
        Map<String, Long> countsByQuestion = selected.stream()
                .collect(Collectors.groupingBy(optionToQuestion::get, Collectors.counting()));
        for (PreferenceQuestion question : questionList) {
            if (question.getSelectionMode() == PreferenceSelectionMode.SINGLE
                    && countsByQuestion.getOrDefault(question.getId(), 0L) > 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Choose only one option for \"" + question.getTitle() + "\"");
            }
        }
        choices.deleteChoicesForUser(userId);
        choices.saveAllAndFlush(selected.stream().map(optionId -> new UserPreferenceChoice(userId, optionId)).toList());
        eventPublisher.publishEvent(new UserPreferencesUpdatedEvent(userId));
        log.info("Preferences saved: userId={}, selectedOptions={}", userId, selected.size());
        return response(userId, questionList, catalog);
    }

    private PreferencesResponse response(UUID userId, List<PreferenceQuestion> questionList, List<PreferenceOption> catalog) {
        var orderedCategories = categories.findAllByOrderByDisplayOrderAscIdAsc();
        Map<String, Integer> categoryOrder = new HashMap<>();
        for (int i = 0; i < orderedCategories.size(); i++) {
            categoryOrder.put(orderedCategories.get(i).getId(), i);
        }
        var categoryDtos = orderedCategories.stream()
                .map(category -> new PreferencesResponse.Category(category.getId(), category.getTitle()))
                .toList();
        var grouped = catalog.stream().collect(Collectors.groupingBy(PreferenceOption::getQuestionId));
        var questionDtos = questionList.stream()
                .sorted(Comparator
                        .comparingInt((PreferenceQuestion q) -> categoryOrder.getOrDefault(q.getCategoryId(), Integer.MAX_VALUE))
                        .thenComparingInt(PreferenceQuestion::getDisplayOrder)
                        .thenComparing(PreferenceQuestion::getId))
                .map(question -> new PreferencesResponse.Question(
                        question.getId(),
                        question.getCategoryId(),
                        question.getTitle(),
                        question.getDescription(),
                        question.getSelectionMode(),
                        grouped.getOrDefault(question.getId(), List.of()).stream()
                                .map(option -> new PreferencesResponse.Option(option.getId(), option.getLabel()))
                                .toList()))
                .toList();
        var selected = choices.findByIdUserIdOrderByIdOptionIdAsc(userId).stream()
                .map(choice -> choice.getId().getOptionId()).toList();
        return new PreferencesResponse(categoryDtos, questionDtos, selected);
    }

    private ResponseStatusException missingUser() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found");
    }
}
