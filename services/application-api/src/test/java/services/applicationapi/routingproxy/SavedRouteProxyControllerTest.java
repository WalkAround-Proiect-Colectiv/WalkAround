package services.applicationapi.routingproxy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withNoContent;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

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
import services.applicationapi.routingproxy.controllers.SavedRouteProxyController;
import services.applicationapi.routingproxy.dto.SavedRouteRequestDto;

class SavedRouteProxyControllerTest {
    private SavedRouteProxyController controller;
    private MockRestServiceServer server;

    @BeforeEach
    void setup() {
        controller = new SavedRouteProxyController();
        ReflectionTestUtils.setField(controller, "routingServiceBaseUrl", "http://routing.test");
        RestTemplate restTemplate = (RestTemplate) ReflectionTestUtils.getField(controller, "restTemplate");
        server = MockRestServiceServer.bindTo(restTemplate).build();
    }

    @Test
    void crudOperationsForwardAuthorizationHeader() {
        String sampleJson = "{\"id\":7,\"startLat\":46.77,\"startLng\":23.59,\"endLat\":46.78,\"endLng\":23.60,\"createdAt\":\"2026-12-01T10:00:00Z\"}";
        SavedRouteRequestDto body = new SavedRouteRequestDto(46.77, 23.59, 46.78, 23.60);

        server.expect(requestTo("http://routing.test/api/v1/saved-routes"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer route-token"))
                .andRespond(withSuccess(sampleJson, MediaType.APPLICATION_JSON));
        ResponseEntity<?> saved = controller.saveRoute("Bearer route-token", body);
        assertThat(saved.getStatusCode()).isEqualTo(HttpStatus.OK);

        server.reset();
        server.expect(requestTo("http://routing.test/api/v1/saved-routes/7"))
                .andExpect(method(HttpMethod.PUT))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer route-token"))
                .andRespond(withSuccess(sampleJson, MediaType.APPLICATION_JSON));
        ResponseEntity<?> updated = controller.updateRoute("Bearer route-token", 7L, body);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        server.reset();
        server.expect(requestTo("http://routing.test/api/v1/saved-routes"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer route-token"))
                .andRespond(withSuccess("[" + sampleJson + "]", MediaType.APPLICATION_JSON));
        ResponseEntity<?> list = controller.getUserRoutes("Bearer route-token");
        assertThat(list.getStatusCode()).isEqualTo(HttpStatus.OK);

        server.reset();
        server.expect(requestTo("http://routing.test/api/v1/saved-routes/7"))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer route-token"))
                .andRespond(withNoContent());
        ResponseEntity<?> deleted = controller.deleteRoute("Bearer route-token", 7L);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    @Test
    void mapsUpstreamErrorsToBadGateway() {
        server.expect(requestTo("http://routing.test/api/v1/saved-routes"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withServerError());

        ResponseEntity<?> response = controller.getUserRoutes("Bearer route-token");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        server.verify();
    }
}
