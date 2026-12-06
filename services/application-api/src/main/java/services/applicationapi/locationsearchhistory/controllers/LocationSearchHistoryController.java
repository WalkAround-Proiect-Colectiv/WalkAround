package services.applicationapi.locationsearchhistory.controllers;

import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import services.applicationapi.locationsearchhistory.dto.LocationSearchHistoryResponse;
import services.applicationapi.locationsearchhistory.dto.RecordLocationSearchRequest;
import services.applicationapi.locationsearchhistory.dto.RecordLocationViewRequest;
import services.applicationapi.locationsearchhistory.service.LocationSearchHistoryAuthenticationException;
import services.applicationapi.locationsearchhistory.service.LocationSearchHistoryService;

@RestController
@RequestMapping("/api/location-search-history")
public class LocationSearchHistoryController {

    private final LocationSearchHistoryService history;

    public LocationSearchHistoryController(LocationSearchHistoryService history) {
        this.history = history;
    }

    @GetMapping
    public ResponseEntity<LocationSearchHistoryResponse> get(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(history.history(userId(jwt)));
    }

    @PostMapping("/searches")
    public ResponseEntity<Void> recordSearch(@AuthenticationPrincipal Jwt jwt,
            @RequestBody RecordLocationSearchRequest request) {
        history.recordSearch(userId(jwt), request);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/views")
    public ResponseEntity<Void> recordView(@AuthenticationPrincipal Jwt jwt,
            @RequestBody RecordLocationViewRequest request) {
        history.recordView(userId(jwt), request);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @DeleteMapping("/searches")
    public ResponseEntity<Void> clearSearches(@AuthenticationPrincipal Jwt jwt) {
        history.clearSearches(userId(jwt));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @DeleteMapping("/views")
    public ResponseEntity<Void> clearViews(@AuthenticationPrincipal Jwt jwt) {
        history.clearViews(userId(jwt));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private UUID userId(Jwt jwt) {
        try {
            if (jwt != null && jwt.getSubject() != null) {
                return UUID.fromString(jwt.getSubject());
            }
        } catch (IllegalArgumentException ignored) {
            // An invalid principal is never trusted for a history query.
        }
        throw new LocationSearchHistoryAuthenticationException();
    }
}
