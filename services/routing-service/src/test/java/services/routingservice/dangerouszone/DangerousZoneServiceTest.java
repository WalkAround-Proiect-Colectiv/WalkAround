package services.routingservice.dangerouszone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import services.routingservice.dangerouszone.dto.DangerousZoneHeatmapResponse;
import services.routingservice.dangerouszone.dto.DangerousZoneRequest;
import services.routingservice.dangerouszone.model.DangerousZone;
import services.routingservice.dangerouszone.model.DangerousZoneCategory;
import services.routingservice.dangerouszone.repository.DangerousZoneRepository;
import services.routingservice.dangerouszone.service.DangerousZoneService;

class DangerousZoneServiceTest {
    private DangerousZoneRepository repository;
    private KafkaTemplate<String, Object> kafkaTemplate;
    private DangerousZoneService service;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setup() throws Exception {
        repository = mock(DangerousZoneRepository.class);
        kafkaTemplate = mock(KafkaTemplate.class);
        service = new DangerousZoneService(repository, kafkaTemplate);
        ReflectionTestUtils.setField(service, "h3Resolution", 9);
    }

    @Test
    void reportZoneComputesH3IndexSavesEntityAndPublishesKafkaEvent() {
        UUID userId = UUID.randomUUID();
        DangerousZoneRequest alwaysActive = new DangerousZoneRequest(
                46.7712, 23.6236, DangerousZoneCategory.NO_LIGHTING, "Dark alley", true,
                LocalTime.of(20, 0), LocalTime.of(6, 0));

        service.reportZone(alwaysActive, userId);

        ArgumentCaptor<DangerousZone> zoneCaptor = ArgumentCaptor.forClass(DangerousZone.class);
        verify(repository).save(zoneCaptor.capture());
        DangerousZone saved = zoneCaptor.getValue();
        assertThat(saved.getH3Index()).isNotBlank();
        assertThat(saved.getCategory()).isEqualTo(DangerousZoneCategory.NO_LIGHTING);
        assertThat(saved.is24_7()).isTrue();
        assertThat(saved.getStartTime()).isNull();
        assertThat(saved.getEndTime()).isNull();
        assertThat(saved.getReportedBy()).isEqualTo(userId);

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(kafkaTemplate).send(eq("dangerous-zones-topic"), eventCaptor.capture());
        DangerousZoneHeatmapResponse event = (DangerousZoneHeatmapResponse) eventCaptor.getValue();
        assertThat(event.h3Index()).isEqualTo(saved.getH3Index());
        assertThat(event.intensity()).isEqualTo(1);
        assertThat(event.topCategories()).containsExactly("NO_LIGHTING");

        DangerousZoneRequest timed = new DangerousZoneRequest(
                46.7712, 23.6236, DangerousZoneCategory.CRIME, "Night risk", false,
                LocalTime.of(22, 0), LocalTime.of(4, 0));
        service.reportZone(timed, userId);
        verify(repository, org.mockito.Mockito.times(2)).save(zoneCaptor.capture());
        assertThat(zoneCaptor.getValue().getStartTime()).isEqualTo(LocalTime.of(22, 0));
        assertThat(zoneCaptor.getValue().getEndTime()).isEqualTo(LocalTime.of(4, 0));
    }

    @Test
    void getHeatmapDataGroupsByH3CellAndDeduplicatesCategories() {
        DangerousZone z1 = DangerousZone.builder().h3Index("cell-a").category(DangerousZoneCategory.NO_LIGHTING).build();
        DangerousZone z2 = DangerousZone.builder().h3Index("cell-a").category(DangerousZoneCategory.NO_LIGHTING).build();
        DangerousZone z3 = DangerousZone.builder().h3Index("cell-a").category(DangerousZoneCategory.CRIME).build();
        DangerousZone z4 = DangerousZone.builder().h3Index("cell-b").category(DangerousZoneCategory.WILD_ANIMALS).build();
        when(repository.findAll()).thenReturn(List.of(z1, z2, z3, z4));

        List<DangerousZoneHeatmapResponse> heatmap = service.getHeatmapData();
        assertThat(heatmap).hasSize(2);
        DangerousZoneHeatmapResponse cellA = heatmap.stream().filter(z -> z.h3Index().equals("cell-a")).findFirst().orElseThrow();
        assertThat(cellA.intensity()).isEqualTo(3);
        assertThat(cellA.topCategories()).containsExactlyInAnyOrder("NO_LIGHTING", "CRIME");
    }
}
