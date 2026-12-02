package services.applicationapi.dangerouszone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class DangerousZoneProxyControllerTest {
    private DangerousZoneProxyController controller;
    private MockRestServiceServer server;

    @BeforeEach
    void setup() {
        controller = new DangerousZoneProxyController();
        ReflectionTestUtils.setField(controller, "routingServiceUrl", "http://routing.test");
        RestTemplate restTemplate = (RestTemplate) ReflectionTestUtils.getField(controller, "restTemplate");
        server = MockRestServiceServer.bindTo(restTemplate).build();
    }

    @Test
    void forwardReportForwardsAuthorizationHeaderAndReturnsOk() {
        server.expect(requestTo("http://routing.test/api/v1/dangerous-zones"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer zone-token"))
                .andRespond(withSuccess());

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer zone-token");

        ResponseEntity<Void> response = controller.forwardReport("{\"latitude\":46.77}", request);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        server.verify();
    }

    @Test
    void fetchAllZonesForwardsAuthorizationHeaderAndReturnsPayload() {
        server.expect(requestTo("http://routing.test/api/v1/dangerous-zones"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer zone-token"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer zone-token");

        ResponseEntity<Object> response = controller.fetchAllZones(request);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        server.verify();
    }
}
