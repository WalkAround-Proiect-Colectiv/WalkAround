package services.applicationapi.ai.tools;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;
import services.applicationapi.ai.core.AiToolProvider;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.service.PreferencesService;

/**
 * Shared read-only {@link AiToolProvider} exposing the authenticated user's profile preferences.
 */
@Component
public class UserContextTools implements AiToolProvider {

    public record SelectedOption(String id, String label) {
    }

    public record QuestionPreference(
            String questionId,
            String categoryId,
            String questionTitle,
            List<SelectedOption> selectedOptions
    ) {
    }

    private final PreferencesService preferencesService;

    public UserContextTools(PreferencesService preferencesService) {
        this.preferencesService = Objects.requireNonNull(preferencesService, "preferencesService must not be null");
    }

    @Tool(
            name = "getUserPreferences",
            description = "Returns the authenticated user's selected profile preferences grouped by question. "
                    + "Optionally filter by categoryId; omit or pass null to retrieve all selected preferences."
    )
    public List<QuestionPreference> getUserPreferences(
            @ToolParam(
                    description = "Optional preference category ID to filter results; omit to return all categories",
                    required = false
            ) String categoryId,
            ToolContext toolContext
    ) {
        UUID userId = AiToolProvider.requireUserId(toolContext);
        PreferencesResponse response = preferencesService.get(userId);
        if (response == null
                || response.selectedOptionIds() == null
                || response.selectedOptionIds().isEmpty()
                || response.questions() == null
                || response.questions().isEmpty()) {
            return List.of();
        }

        String filterCategory = (categoryId == null || categoryId.isBlank()) ? null : categoryId.strip();
        Set<String> selectedIds = Set.copyOf(response.selectedOptionIds());

        List<QuestionPreference> results = new ArrayList<>();
        for (PreferencesResponse.Question question : response.questions()) {
            if (filterCategory != null
                    && (question.categoryId() == null || !filterCategory.equalsIgnoreCase(question.categoryId()))) {
                continue;
            }
            List<PreferencesResponse.Option> options = question.options();
            if (options == null || options.isEmpty()) {
                continue;
            }
            List<SelectedOption> matchedOptions = options.stream()
                    .filter(option -> selectedIds.contains(option.id()))
                    .map(option -> new SelectedOption(option.id(), option.label()))
                    .toList();
            if (!matchedOptions.isEmpty()) {
                results.add(new QuestionPreference(
                        question.id(),
                        question.categoryId(),
                        question.title(),
                        matchedOptions
                ));
            }
        }
        return List.copyOf(results);
    }
}
