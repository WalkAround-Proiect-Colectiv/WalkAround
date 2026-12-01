package services.routingservice.savedroutes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.routingservice.savedroutes.dto.SavedRouteRequestDto;
import services.routingservice.savedroutes.dto.SavedRouteResponseDto;
import services.routingservice.savedroutes.model.SavedRoute;
import services.routingservice.savedroutes.repository.SavedRouteRepository;
import services.routingservice.savedroutes.service.SavedRouteServiceImpl;

class SavedRouteServiceTest {
    private SavedRouteRepository repository;
    private SavedRouteServiceImpl service;

    @BeforeEach
    void setup() {
        repository = mock(SavedRouteRepository.class);
        service = new SavedRouteServiceImpl(repository);
    }

    @Test
    void saveAndListRoutesMapDtoFields() {
        when(repository.save(any())).thenAnswer(inv -> {
            SavedRoute r = inv.getArgument(0);
            r.setId(10L);
            return r;
        });

        SavedRouteResponseDto saved = service.saveRoute("user-1", new SavedRouteRequestDto(46.77, 23.59, 46.78, 23.60));
        assertThat(saved.id()).isEqualTo(10L);
        assertThat(saved.startLat()).isEqualTo(46.77);

        SavedRoute existing = new SavedRoute();
        existing.setId(10L);
        existing.setUserId("user-1");
        existing.setStartLat(46.77);
        existing.setStartLng(23.59);
        existing.setEndLat(46.78);
        existing.setEndLng(23.60);
        when(repository.findAllByUserIdOrderByCreatedAtDesc("user-1")).thenReturn(List.of(existing));

        List<SavedRouteResponseDto> list = service.getUserSavedRoutes("user-1");
        assertThat(list).hasSize(1);
        assertThat(list.get(0).id()).isEqualTo(10L);
    }

    @Test
    void updateAndDeleteEnforceOwnership() {
        SavedRoute owned = new SavedRoute();
        owned.setId(5L);
        owned.setUserId("user-1");
        when(repository.findByIdAndUserId(5L, "user-1")).thenReturn(Optional.of(owned));
        when(repository.findByIdAndUserId(5L, "other-user")).thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SavedRouteResponseDto updated = service.updateRoute("user-1", 5L, new SavedRouteRequestDto(46.1, 23.1, 46.2, 23.2));
        assertThat(updated.endLat()).isEqualTo(46.2);

        assertThatThrownBy(() -> service.updateRoute("other-user", 5L, new SavedRouteRequestDto(46.1, 23.1, 46.2, 23.2)))
                .isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> service.deleteRoute("other-user", 5L))
                .isInstanceOf(RuntimeException.class);

        service.deleteRoute("user-1", 5L);
        verify(repository).delete(owned);
    }
}
