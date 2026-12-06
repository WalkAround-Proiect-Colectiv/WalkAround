package services.applicationapi.locationsearchhistory;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.locationsearchhistory.dto.RecordLocationSearchRequest;
import services.applicationapi.locationsearchhistory.dto.RecordLocationViewRequest;
import services.applicationapi.locationsearchhistory.repository.LocationSearchHistoryRepository;
import services.applicationapi.locationsearchhistory.service.InvalidLocationSearchHistoryException;
import services.applicationapi.locationsearchhistory.service.LocationSearchHistoryServiceImpl;

class LocationSearchHistoryServiceTest {
    private final UUID userId = UUID.randomUUID();
    private LocationSearchHistoryRepository repository;
    private LocationSearchHistoryServiceImpl service;

    @BeforeEach
    void setup() {
        repository = mock(LocationSearchHistoryRepository.class);
        service = new LocationSearchHistoryServiceImpl(repository);
    }

    @Test
    void recordSearchNormalizesTextAndKeepsTheNewestEntries() {
        service.recordSearch(userId, new RecordLocationSearchRequest("  Piața   Unirii "));

        verify(repository).upsertSearch(userId, "Piața Unirii", "piața unirii");
        verify(repository).trimSearches(userId, LocationSearchHistoryServiceImpl.MAX_ENTRIES);
    }

    @Test
    void recordSearchKeepsCoordinateText() {
        service.recordSearch(userId, new RecordLocationSearchRequest("46.7712, 23.6236"));

        verify(repository).upsertSearch(userId, "46.7712, 23.6236", "46.7712, 23.6236");
    }

    @Test
    void recordSearchRejectsBlankLongAndControlText() {
        assertThatThrownBy(() -> service.recordSearch(userId, new RecordLocationSearchRequest("   ")))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordSearch(userId, new RecordLocationSearchRequest("a".repeat(201))))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordSearch(userId, new RecordLocationSearchRequest("Cluj\u0000")))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordSearch(userId, null))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        verify(repository, never()).upsertSearch(any(), anyString(), anyString());
    }

    @Test
    void recordViewRoundsCoordinatesAndAllowsMissingDetail() {
        service.recordView(userId, new RecordLocationViewRequest(" Muzeul de Artă ", null, 46.77123456, 23.58998765));

        verify(repository).upsertView(userId, "Muzeul de Artă", "", 46.771235, 23.589988);
        verify(repository).trimViews(userId, LocationSearchHistoryServiceImpl.MAX_ENTRIES);
    }

    @Test
    void recordViewRejectsInvalidLocations() {
        assertThatThrownBy(() -> service.recordView(userId, new RecordLocationViewRequest("", "", 46.0, 23.0)))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordView(userId, new RecordLocationViewRequest("Place", "", 91.0, 23.0)))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordView(userId, new RecordLocationViewRequest("Place", "", 46.0, null)))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        assertThatThrownBy(() -> service.recordView(userId, new RecordLocationViewRequest("Place", "", Double.NaN, 23.0)))
                .isInstanceOf(InvalidLocationSearchHistoryException.class);
        verify(repository, never()).upsertView(any(), anyString(), anyString(), anyDouble(), anyDouble());
    }
}
