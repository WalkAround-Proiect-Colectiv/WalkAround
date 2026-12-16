package services.applicationapi.journal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.repository.JournalWishListRepository;
import services.applicationapi.journal.service.JournalWishListServiceImpl;
import services.applicationapi.tripplan.service.cityairport.CityLocationProvider;

class JournalWishListServiceTest {
    private final JournalWishListRepository cities = mock(JournalWishListRepository.class);
    private final CityLocationProvider locations = mock(CityLocationProvider.class);
    private final JournalWishListServiceImpl service = new JournalWishListServiceImpl(cities, locations);
    private final UUID owner = UUID.randomUUID();

    @Test
    void addNormalizesTheSelectionAndSavesItsResolvedLocation() {
        var saved = new JournalWishListRepository.City(UUID.randomUUID(), "Cluj-Napoca", "RO",
                46.77, 23.59, Instant.now());
        when(locations.find("Cluj-Napoca", "RO"))
                .thenReturn(new CityLocationProvider.CityLocation(46.77, 23.59));
        when(cities.add(owner, "Cluj-Napoca", "RO", 46.77, 23.59)).thenReturn(saved);

        assertThat(service.add(owner, "  Cluj-Napoca  ", "ro")).isEqualTo(saved);
        verify(cities).find(owner, "Cluj-Napoca", "RO");
    }

    @Test
    void addReturnsAnExistingCityWithoutLookingItUpAgain() {
        var saved = new JournalWishListRepository.City(UUID.randomUUID(), "Paris", "FR",
                48.86, 2.35, Instant.now());
        when(cities.find(owner, "Paris", "FR")).thenReturn(Optional.of(saved));

        assertThat(service.add(owner, "Paris", "FR")).isEqualTo(saved);
        verifyNoInteractions(locations);
        verify(cities, never()).add(any(), any(), any(), anyDouble(), anyDouble());
    }

    @Test
    void addRejectsInvalidInputBeforeQueryingTheRepository() {
        assertThatThrownBy(() -> service.add(owner, "Paris", "F1"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        verifyNoInteractions(cities, locations);
    }

    @Test
    void removeReportsAnUnknownOrUnownedCity() {
        UUID id = UUID.randomUUID();
        assertThatThrownBy(() -> service.remove(owner, id))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        verify(cities).delete(owner, id);
    }
}
