package services.applicationapi.journal.controllers;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.repository.JournalDayRepository;
import services.applicationapi.journal.service.JournalCoverImageStorage;

@RestController
@RequestMapping("/api/journal/trips")
public class JournalVisitedCitiesController {
    public record VisitedCity(UUID tripId, UUID dayId, String city, String countryCode,
                              Double latitude, Double longitude, String thumbnailUrl) {}
    private final JournalDayRepository days;
    private final JournalCoverImageStorage images;

    public JournalVisitedCitiesController(JournalDayRepository days, JournalCoverImageStorage images) {
        this.days = days;
        this.images = images;
    }

    @GetMapping("/visited-cities")
    public ResponseEntity<List<VisitedCity>> list(@AuthenticationPrincipal Jwt jwt) {
        UUID owner;
        try { owner = UUID.fromString(jwt.getSubject()); }
        catch (RuntimeException exception) { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again."); }
        var places = days.visitedPlaces(owner).stream().map(place -> new VisitedCity(
                place.tripId(), place.dayId(), place.city(), place.countryCode(),
                place.latitude(), place.longitude(),
                place.coverPath() == null ? null : images.thumbnailUrl(place.coverPath()))).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(places);
    }
}
