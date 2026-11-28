package services.applicationapi.routecalculation.controllers;

import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;
import services.applicationapi.routecalculation.dto.RouteRequestDto;

@RestController
@RequestMapping("/api/v1/routes")
public class RouteProxyController {

    private static final Logger log = LoggerFactory.getLogger(RouteProxyController.class);

    @Value("${app.routing-service.url}")
    private String routingServiceUrl;

    private final RestTemplate restTemplate = buildRestTemplate();

    private static RestTemplate buildRestTemplate() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3_000);
        factory.setReadTimeout(20_000);
        return new RestTemplate(factory);
    }

    @PostMapping("/pedestrian")
    public ResponseEntity<?> getPedestrianRoute(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authHeader,
            @Valid @RequestBody RouteRequestDto request)
    {
        String url = routingServiceUrl + "/api/v1/routes/pedestrian";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(HttpHeaders.AUTHORIZATION, authHeader);
        HttpEntity<RouteRequestDto> entity = new HttpEntity<>(request, headers);
        try
        {
            ResponseEntity<String> response = restTemplate.exchange(url, HttpMethod.POST, entity, String.class);
            return ResponseEntity.status(response.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(response.getBody());
        }
        catch (RestClientResponseException exception)
        {
            int status = exception.getStatusCode().value();
            String body = exception.getResponseBodyAsString();

            if (status == HttpStatus.UNAUTHORIZED.value())
            {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Authentication required"));
            }

            if (status == 422 || status == 400)
            {
                log.info("Routing service rejected the request with HTTP {}: {}", status, body);
                return ResponseEntity.status(status)
                        .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                        .body(body);
            }

            log.warn("Routing service returned HTTP {}: {}", status, body);
            return unavailable();
        }
        catch (RestClientException exception)
        {
            log.warn("Routing service request failed: {}", exception.getClass().getSimpleName());
            return unavailable();
        }
        catch (Exception exception)
        {
            log.error("Unexpected routing proxy failure", exception);
            HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
            return ResponseEntity.status(status)
                    .body(ProblemDetail.forStatusAndDetail(status, "Route could not be retrieved"));
        }
    }

    private ResponseEntity<ProblemDetail> unavailable()
    {
        HttpStatus status = HttpStatus.BAD_GATEWAY;
        return ResponseEntity.status(status)
                .body(ProblemDetail.forStatusAndDetail(status, "Routing is temporarily unavailable"));
    }
}