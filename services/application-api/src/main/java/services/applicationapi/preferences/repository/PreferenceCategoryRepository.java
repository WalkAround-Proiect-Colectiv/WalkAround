package services.applicationapi.preferences.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import services.applicationapi.preferences.model.PreferenceCategory;

public interface PreferenceCategoryRepository extends JpaRepository<PreferenceCategory, String> {
    List<PreferenceCategory> findAllByOrderByDisplayOrderAscIdAsc();
}
