package services.applicationapi.journalplaces.controllers;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import services.applicationapi.journalplaces.dto.AddJournalPlaceRequest;
import services.applicationapi.journalplaces.dto.JournalPlace;
import services.applicationapi.journalplaces.dto.PlaceSuggestion;
import services.applicationapi.journalplaces.service.JournalPlacesException;
import services.applicationapi.journalplaces.service.JournalPlacesService;

/** Places to visit in a private journal trip. The owner always comes from the access token. */
@RestController
@RequestMapping("/api/journal/trips/{tripId}/places")
public class JournalPlacesController {

    private final JournalPlacesService service;

    public JournalPlacesController(JournalPlacesService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<JournalPlace>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(owner(jwt), tripId));
    }

    @GetMapping("/search")
    public ResponseEntity<List<PlaceSuggestion>> search(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                                        @RequestParam String q) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.search(owner(jwt), tripId, q));
    }

    @PostMapping
    public ResponseEntity<JournalPlace> add(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                            @RequestBody AddJournalPlaceRequest request) {
        var result = service.add(owner(jwt), tripId, request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .cacheControl(CacheControl.noStore()).body(result.place());
    }

    @DeleteMapping("/{placeId}")
    public ResponseEntity<Void> remove(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                       @PathVariable UUID placeId) {
        service.remove(owner(jwt), tripId, placeId);
        return ResponseEntity.noContent().build();
    }

    private static UUID owner(Jwt jwt) {
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (RuntimeException exception) {
            throw new JournalPlacesException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }
}
