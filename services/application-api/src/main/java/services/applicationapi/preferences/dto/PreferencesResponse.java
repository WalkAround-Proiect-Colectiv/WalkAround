package services.applicationapi.preferences.dto;

import java.util.List;
import services.applicationapi.preferences.model.PreferenceSelectionMode;

public record PreferencesResponse(List<Category> categories, List<Question> questions, List<String> selectedOptionIds) {
    public record Category(String id, String title) {}
    public record Question(String id, String categoryId, String title, String description,
                           PreferenceSelectionMode selectionMode, List<Option> options) {}
    public record Option(String id, String label) {}
}
