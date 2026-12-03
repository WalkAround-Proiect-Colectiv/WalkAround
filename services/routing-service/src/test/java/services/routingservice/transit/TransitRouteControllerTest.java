package services.routingservice.transit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import services.routingservice.transit.controllers.TransitRouteController;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitRouteResponse;
import services.routingservice.transit.exception.TransitExceptionHandler;
import services.routingservice.transit.exception.TransitUnavailableException;
import services.routingservice.transit.service.TransitRouteService;

class TransitRouteControllerTest {

    private static final String VALID = """
            {"start":{"lat":46.77,"lng":23.58},"end":{"lat":46.78,"lng":23.59},"modes":["TRAM"]}""";

    private final TransitRouteService service = mock(TransitRouteService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new TransitRouteController(service))
            .setControllerAdvice(new TransitExceptionHandler()).build();

    private ResultActions search(String body) throws Exception {
        return mvc.perform(post("/api/v1/transit/routes").contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void returnsJourneysWithIsoTimes() throws Exception {
        Instant time = Instant.parse("2026-12-02T08:00:00Z");
        when(service.findRoutes(any())).thenReturn(new TransitRouteResponse(
                List.of(new TransitJourney(time, time.plusSeconds(60), 60, 0, List.of())), true));
        search(VALID).andExpect(status().isOk())
                .andExpect(jsonPath("$.journeys[0].departure").value("2026-12-02T08:00:00Z"))
                .andExpect(jsonPath("$.holidayWarning").value(true));
    }

    @Test
    void explainsWhenPublicTransportIsUnavailable() throws Exception {
        when(service.findRoutes(any())).thenThrow(new TransitUnavailableException("internal reason"));
        search(VALID).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Public transport is unavailable right now. Please try again later."));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{}", "not json",
            "{\"start\":{\"lat\":46.77,\"lng\":23.58},\"end\":{\"lat\":46.78,\"lng\":23.59},\"modes\":[]}",
            "{\"start\":{\"lat\":46.77,\"lng\":23.58},\"end\":{\"lat\":46.78,\"lng\":23.59},\"modes\":[\"PLANE\"]}",
            "{\"start\":{\"lat\":46.77},\"end\":{\"lat\":46.78,\"lng\":23.59},\"modes\":[\"BUS\"]}",
            "{\"start\":{\"lat\":48.85,\"lng\":2.35},\"end\":{\"lat\":46.78,\"lng\":23.59},\"modes\":[\"BUS\"]}"})
    void rejectsInvalidSearches(String body) throws Exception {
        search(body).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
}
