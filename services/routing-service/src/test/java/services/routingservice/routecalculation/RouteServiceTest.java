package services.routingservice.routecalculation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.uber.h3core.H3Core;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Set;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestTemplate;
import services.routingservice.dangerouszone.repository.DangerousZoneRepository;
import services.routingservice.routecalculation.dto.PointDto;
import services.routingservice.routecalculation.dto.RouteRequestDto;
import services.routingservice.routecalculation.exception.NoSafeRouteException;
import services.routingservice.routecalculation.exception.RouteExceptionHandler;
import services.routingservice.routecalculation.service.RouteServiceImpl;

class RouteServiceTest {
    private DangerousZoneRepository dangerZoneRepo;
    private RouteServiceImpl service;
    private MockRestServiceServer server;
    private H3Core h3;

    @BeforeEach
    void setup() throws Exception {
        dangerZoneRepo = mock(DangerousZoneRepository.class);
        service = new RouteServiceImpl(dangerZoneRepo);
        ReflectionTestUtils.setField(service, "h3Resolution", 9);
        ReflectionTestUtils.setField(service, "dangerZonesSizeLimit", 2);
        ReflectionTestUtils.setField(service, "extraRadius", 0.02);
        ReflectionTestUtils.setField(service, "valhallaUrl", "http://valhalla.test/route");
        ReflectionTestUtils.setField(service, "valhallaLanguage", "en-US");
        RestTemplate restTemplate = (RestTemplate) ReflectionTestUtils.getField(service, "restTemplate");
        server = MockRestServiceServer.bindTo(restTemplate).build();
        h3 = H3Core.newInstance();
    }

    @Test
    void calculatesBasicPedestrianRouteWithoutAvoidance() {
        server.expect(requestTo("http://valhalla.test/route"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(Matchers.containsString("\"costing\":\"pedestrian\"")))
                .andRespond(withSuccess("{\"trip\":{\"legs\":[]}}", MediaType.APPLICATION_JSON));

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.7700, 23.5900),
                new PointDto(46.7800, 23.6000),
                List.of(), false, null);

        String response = service.calculatePedestrianRoute(request);
        assertThat(response).isEqualTo("{\"trip\":{\"legs\":[]}}");
        verifyNoInteractions(dangerZoneRepo);
        server.verify();
    }

    @Test
    void excludesActiveDangerPolygonsWhenAvoidDangerEnabled() {
        String dangerCell = h3.latLngToCellAddress(46.7750, 23.5950, 9);
        when(dangerZoneRepo.findDangerCells(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(Set.of(dangerCell));

        server.expect(requestTo("http://valhalla.test/route"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(Matchers.containsString("\"exclude_polygons\"")))
                .andRespond(withSuccess("{\"trip\":{\"legs\":[]}}", MediaType.APPLICATION_JSON));

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.7600, 23.5800),
                new PointDto(46.7900, 23.6100),
                List.of(), true, ZonedDateTime.of(2026, 12, 1, 21, 0, 0, 0, ZoneId.of("Europe/Bucharest")));

        String response = service.calculatePedestrianRoute(request);
        assertThat(response).contains("trip");
        server.verify();
    }

    @Test
    void throwsPointInDangerZoneWhenStartOrEndIsInsideActiveCell() {
        String startCell = h3.latLngToCellAddress(46.7700, 23.5900, 9);
        when(dangerZoneRepo.findDangerCells(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(Set.of(startCell));

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.7700, 23.5900),
                new PointDto(46.7900, 23.6100),
                List.of(), true, null);

        assertThatThrownBy(() -> service.calculatePedestrianRoute(request))
                .isInstanceOf(NoSafeRouteException.class)
                .satisfies(ex -> assertThat(((NoSafeRouteException) ex).getReason())
                        .isEqualTo(NoSafeRouteException.Reason.POINT_IN_DANGER_ZONE));
    }

    @Test
    void throwsTooManyZonesWhenDisjointCellsExceedLimit() {
        Set<String> manyCells = Set.of(
                h3.latLngToCellAddress(46.7000, 23.5000, 9),
                h3.latLngToCellAddress(46.7500, 23.5500, 9),
                h3.latLngToCellAddress(46.8000, 23.6500, 9));
        when(dangerZoneRepo.findDangerCells(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(manyCells);

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.6000, 23.4000),
                new PointDto(46.9000, 23.7000),
                List.of(), true, null);

        assertThatThrownBy(() -> service.calculatePedestrianRoute(request))
                .isInstanceOf(NoSafeRouteException.class)
                .satisfies(ex -> assertThat(((NoSafeRouteException) ex).getReason())
                        .isEqualTo(NoSafeRouteException.Reason.TOO_MANY_ZONES));
    }

    @Test
    void mapsValhalla400ToNoPathExceptionAndHandlesErrorsInAdvice() {
        server.expect(requestTo("http://valhalla.test/route"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withBadRequest());

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.7700, 23.5900),
                new PointDto(46.7800, 23.6000),
                List.of(), false, null);

        assertThatThrownBy(() -> service.calculatePedestrianRoute(request))
                .isInstanceOf(NoSafeRouteException.class)
                .satisfies(ex -> assertThat(((NoSafeRouteException) ex).getReason())
                        .isEqualTo(NoSafeRouteException.Reason.NO_PATH));

        RouteExceptionHandler handler = new RouteExceptionHandler();
        ProblemDetail unprocessable = handler.handleNoSafeRoute(
                new NoSafeRouteException(NoSafeRouteException.Reason.NO_PATH, "Blocked"));
        assertThat(unprocessable.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY.value());
        assertThat(unprocessable.getProperties()).containsEntry("reason", "NO_PATH");

        ProblemDetail badGateway = handler.handleDownstreamRoutingError(
                new HttpServerErrorException(HttpStatus.INTERNAL_SERVER_ERROR, "Valhalla error"));
        assertThat(badGateway.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY.value());

        ProblemDetail badRequest = handler.handleBadRequest(
                new HttpMessageNotReadableException("bad json", new MockHttpInputMessage(new byte[0])));
        assertThat(badRequest.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());

        ProblemDetail internal = handler.handleUnexpectedException(new RuntimeException("boom"));
        assertThat(internal.getStatus()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR.value());
    }
}
