package services.routingservice.transit.controllers;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import services.routingservice.transit.dto.TransitRouteRequest;
import services.routingservice.transit.dto.TransitRouteResponse;
import services.routingservice.transit.service.TransitRouteService;

@RestController
@RequestMapping("/api/v1/transit/routes")
public class TransitRouteController {

    private final TransitRouteService service;

    public TransitRouteController(TransitRouteService service) {
        this.service = service;
    }

    @PostMapping
    public TransitRouteResponse findRoutes(@Valid @RequestBody TransitRouteRequest request) {
        return service.findRoutes(request);
    }
}
