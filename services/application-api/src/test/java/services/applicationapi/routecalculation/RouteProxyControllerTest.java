package services.applicationapi.routecalculation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withUnauthorizedRequest;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;
import services.applicationapi.routecalculation.controllers.RouteProxyController;
import services.applicationapi.routecalculation.dto.PointDto;
import services.applicationapi.routecalculation.dto.RouteRequestDto;

class RouteProxyControllerTest {
    private RouteProxyController controller;
    private MockRestServiceServer server;

    @BeforeEach
    void setup() {
        controller = new RouteProxyController();
        ReflectionTestUtils.setField(controller, "routingServiceUrl", "http://routing.test");
        RestTemplate restTemplate = (RestTemplate) ReflectionTestUtils.getField(controller, "restTemplate");
        server = MockRestServiceServer.bindTo(restTemplate).build();
    }

    @Test
    void forwardsAuthorizationHeaderToRoutingService() {
        server.expect(requestTo("http://routing.test/api/v1/routes/pedestrian"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer test-token"))
                .andRespond(withSuccess("{\"trip\":{}}", MediaType.APPLICATION_JSON));

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.77, 23.59),
                new PointDto(46.78, 23.60),
                List.of(),
                false,
                null
        );

        ResponseEntity<?> response = controller.getPedestrianRoute("Bearer test-token", request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo("{\"trip\":{}}");
        server.verify();
    }

    @Test
    void propagatesUnauthorizedFromRoutingService() {
        server.expect(requestTo("http://routing.test/api/v1/routes/pedestrian"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withUnauthorizedRequest());

        RouteRequestDto request = new RouteRequestDto(
                new PointDto(46.77, 23.59),
                new PointDto(46.78, 23.60),
                List.of(),
                false,
                null
        );

        ResponseEntity<?> response = controller.getPedestrianRoute("Bearer expired-token", request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        server.verify();
    }
}
