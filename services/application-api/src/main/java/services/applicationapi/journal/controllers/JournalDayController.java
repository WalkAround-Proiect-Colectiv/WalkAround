package services.applicationapi.journal.controllers;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.dto.JournalDay;
import services.applicationapi.journal.dto.JournalDayRequest;
import services.applicationapi.journal.dto.JournalDayMedia;
import services.applicationapi.journal.service.JournalDayException;
import services.applicationapi.journal.service.JournalDayService;
import services.applicationapi.journal.service.JournalDayMediaService;
import services.applicationapi.journal.service.JournalLocationSearch;
import services.applicationapi.placesearch.dto.PlaceSearchResult;

@RestController
@RequestMapping("/api/journal/trips/{tripId}")
public class JournalDayController {
    private final JournalDayService days;
    private final JournalLocationSearch locations;
    private final JournalDayMediaService media;

    public JournalDayController(JournalDayService days, JournalLocationSearch locations,
                                JournalDayMediaService media) {
        this.days = days;
        this.locations = locations;
        this.media = media;
    }

    @GetMapping("/days")
    public ResponseEntity<List<JournalDay>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(days.list(owner(jwt), tripId));
    }

    @PostMapping("/days")
    public ResponseEntity<JournalDay> create(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                             @Valid @RequestBody JournalDayRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(days.create(owner(jwt), tripId, request));
    }

    @PutMapping("/days/{dayId}")
    public ResponseEntity<JournalDay> update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                             @PathVariable UUID dayId, @Valid @RequestBody JournalDayRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(days.update(owner(jwt), tripId, dayId, request));
    }

    @DeleteMapping("/days/{dayId}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                       @PathVariable UUID dayId) {
        days.delete(owner(jwt), tripId, dayId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping(value = "/days/{dayId}/cover-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<JournalDay> cover(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                            @PathVariable UUID dayId, @RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(days.uploadCover(owner(jwt), tripId, dayId, file));
    }

    @DeleteMapping("/days/{dayId}/cover-image")
    public ResponseEntity<JournalDay> removeCover(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId,
                                                   @PathVariable UUID dayId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(days.removeCover(owner(jwt), tripId, dayId));
    }

    @PostMapping(value = "/days/{dayId}/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<JournalDayMedia> uploadMedia(@AuthenticationPrincipal Jwt jwt,
                                                       @PathVariable UUID tripId, @PathVariable UUID dayId,
                                                       @RequestParam UUID mediaId, @RequestParam String kind,
                                                       @RequestParam("file") MultipartFile file,
                                                       @RequestParam(required = false) Integer durationSeconds) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(media.upload(owner(jwt), tripId, dayId, mediaId, kind, file, durationSeconds));
    }

    @GetMapping("/days/{dayId}/media/{mediaId}")
    public ResponseEntity<JournalDayMedia> getMedia(@AuthenticationPrincipal Jwt jwt,
                                                     @PathVariable UUID tripId, @PathVariable UUID dayId,
                                                     @PathVariable UUID mediaId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(media.get(owner(jwt), tripId, dayId, mediaId));
    }

    @DeleteMapping("/days/{dayId}/media/{mediaId}")
    public ResponseEntity<Void> deleteMedia(@AuthenticationPrincipal Jwt jwt,
                                             @PathVariable UUID tripId, @PathVariable UUID dayId,
                                             @PathVariable UUID mediaId) {
        media.delete(owner(jwt), tripId, dayId, mediaId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/locations")
    public ResponseEntity<List<PlaceSearchResult>> locations(@AuthenticationPrincipal Jwt jwt,
                                                             @PathVariable UUID tripId, @RequestParam String q) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(locations.search(owner(jwt), tripId, q));
    }

    private UUID owner(Jwt jwt) {
        try { return UUID.fromString(jwt.getSubject()); }
        catch (RuntimeException exception) {
            throw new JournalDayException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }
}
