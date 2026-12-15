package services.applicationapi.journal.controllers;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.dto.JournalNote;
import services.applicationapi.journal.dto.JournalNoteRequest;
import services.applicationapi.journal.service.JournalNoteService;

@RestController
@RequestMapping("/api/journal/trips/{tripId}/notes")
public class JournalNoteController {

    private final JournalNoteService notes;

    public JournalNoteController(JournalNoteService notes) {
        this.notes = notes;
    }

    @GetMapping
    public ResponseEntity<List<JournalNote>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(notes.list(owner(jwt), tripId));
    }

    @GetMapping("/{noteId}")
    public ResponseEntity<JournalNote> get(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID tripId,
            @PathVariable UUID noteId
    ) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(notes.get(owner(jwt), tripId, noteId));
    }

    @PostMapping
    public ResponseEntity<JournalNote> create(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID tripId,
            @RequestBody JournalNoteRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(notes.create(owner(jwt), tripId, request));
    }

    @PutMapping("/{noteId}")
    public ResponseEntity<JournalNote> update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID tripId,
            @PathVariable UUID noteId,
            @RequestBody JournalNoteRequest request
    ) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(notes.update(owner(jwt), tripId, noteId, request));
    }

    @DeleteMapping("/{noteId}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID tripId,
            @PathVariable UUID noteId
    ) {
        notes.delete(owner(jwt), tripId, noteId);
        return ResponseEntity.noContent().build();
    }

    private UUID owner(Jwt jwt) {
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }
}