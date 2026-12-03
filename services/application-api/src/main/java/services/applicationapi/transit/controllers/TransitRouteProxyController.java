package services.applicationapi.transit.controllers;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;

/** Forwards public transport searches of signed-in users to the routing service, which validates them. */
@RestController
@RequestMapping("/api/v1/transit/routes")
public class TransitRouteProxyController {

    private static final Logger log = LoggerFactory.getLogger(TransitRouteProxyController.class);
    /** Statuses whose explanation is written for the user. */
    private static final Set<Integer> FORWARDED = Set.of(400, 503);

    public record Point(Double lat, Double lng) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SearchRequest(Point start, Point end, Set<String> modes) {}

    private final String routingServiceUrl;
    private final RestTemplate restTemplate;

    public TransitRouteProxyController(@Value("${app.routing-service.url}") String routingServiceUrl) {
        this.routingServiceUrl = routingServiceUrl;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2_000);
        factory.setReadTimeout(12_000);
        this.restTemplate = new RestTemplate(factory);
    }

    RestTemplate restTemplate() {
        return restTemplate;
    }

    @PostMapping
    public ResponseEntity<?> findRoutes(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
                                        @RequestBody SearchRequest request) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.AUTHORIZATION, authorization);
        headers.setContentType(MediaType.APPLICATION_JSON);
        try {
            ResponseEntity<byte[]> response = restTemplate.exchange(routingServiceUrl + "/api/v1/transit/routes",
                    HttpMethod.POST, new HttpEntity<>(request, headers), byte[].class);
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(response.getBody());
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            log.warn("Routing service answered a public transport search with HTTP {}", status);
            if (FORWARDED.contains(status)) {
                return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                        .body(exception.getResponseBodyAsByteArray());
            }
            return unavailable();
        } catch (RestClientException exception) {
            log.warn("Public transport search failed: {}", exception.getClass().getSimpleName());
            return unavailable();
        }
    }

    private ResponseEntity<ProblemDetail> unavailable() {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_GATEWAY, "Public transport is unavailable right now. Please try again later."));
    }
}
