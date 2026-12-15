package services.applicationapi.journal.service;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.dto.JournalNote;
import services.applicationapi.journal.dto.JournalNoteRequest;
import services.applicationapi.journal.repository.JournalNoteRepository;
import services.applicationapi.journal.repository.JournalTripRepository;
import tools.jackson.databind.ObjectMapper;

@Service
public class JournalNoteService {

    private static final Logger log = LoggerFactory.getLogger(JournalNoteService.class);
    private static final int TITLE_MAX_LENGTH = 120;
    private static final int CONTENT_MAX_LENGTH = 10000;

    private final JournalNoteRepository notes;
    private final JournalTripRepository trips;
    private final ObjectMapper json;

    public JournalNoteService(JournalNoteRepository notes, JournalTripRepository trips, ObjectMapper json) {
        this.notes = notes;
        this.trips = trips;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<JournalNote> list(UUID owner, UUID tripId) {
        requireTrip(owner, tripId);
        return notes.listByTrip(owner, tripId);
    }

    @Transactional(readOnly = true)
    public JournalNote get(UUID owner, UUID tripId, UUID noteId) {
        requireTrip(owner, tripId);
        return notes.find(owner, tripId, noteId)
                .map(JournalNoteRepository.Stored::note)
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "Journal note not found."));
    }

    @Transactional
    public JournalNote create(UUID owner, UUID tripId, JournalNoteRequest request) {
        if (request == null) {
            throw failure(HttpStatus.BAD_REQUEST, "Check the note details and try again.");
        }
        requireTrip(owner, tripId);
        if (!trips.lockOwner(owner)) {
            throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        requireTrip(owner, tripId);

        NormalizedNote normalized = normalize(request);
        UUID noteId = request.requestId() != null ? request.requestId() : UUID.randomUUID();
        String fingerprint = fingerprint(tripId, normalized);

        if (request.requestId() != null) {
            var existing = notes.find(owner, tripId, request.requestId());
            if (existing.isPresent()) {
                if (!existing.get().fingerprint().equals(fingerprint)) {
                    throw failure(HttpStatus.CONFLICT, "This save request was already used. Please try saving again.");
                }
                return existing.get().note();
            }
        }

        try {
            return notes.create(owner, tripId, noteId, normalized.title(), normalized.content(), fingerprint);
        } catch (DataIntegrityViolationException exception) {
            throw failure(HttpStatus.CONFLICT, "The note could not be saved. Refresh and try again.");
        }
    }

    @Transactional
    public JournalNote update(UUID owner, UUID tripId, UUID noteId, JournalNoteRequest request) {
        if (request == null) {
            throw failure(HttpStatus.BAD_REQUEST, "Check the note details and try again.");
        }
        if (request.requestId() != null && !noteId.equals(request.requestId())) {
            throw failure(HttpStatus.BAD_REQUEST, "Note request ID does not match the route note ID.");
        }
        requireTrip(owner, tripId);
        if (!trips.lockOwner(owner)) {
            throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        requireTrip(owner, tripId);

        NormalizedNote normalized = normalize(request);
        return notes.update(owner, tripId, noteId, normalized.title(), normalized.content())
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "Journal note not found."));
    }

    @Transactional
    public void delete(UUID owner, UUID tripId, UUID noteId) {
        requireTrip(owner, tripId);
        if (!trips.lockOwner(owner)) {
            throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        requireTrip(owner, tripId);
        if (notes.delete(owner, tripId, noteId) == 0) {
            throw failure(HttpStatus.NOT_FOUND, "Journal note not found.");
        }
    }

    private void requireTrip(UUID owner, UUID tripId) {
        if (trips.find(owner, tripId).isEmpty()) {
            throw failure(HttpStatus.NOT_FOUND, "Journal trip not found.");
        }
    }

    private NormalizedNote normalize(JournalNoteRequest request) {
        String title = optionalText(request.title(), TITLE_MAX_LENGTH, false, "Note title");
        String content = optionalText(request.content(), CONTENT_MAX_LENGTH, true, "Note content");
        if (title == null && content == null) {
            throw failure(HttpStatus.BAD_REQUEST, "Add a title or some note content before saving.");
        }
        return new NormalizedNote(title, content);
    }

    private String optionalText(String value, int limit, boolean multiline, String field) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String stripped = value.strip();
        if (stripped.length() > limit
                || stripped.codePoints().anyMatch(character -> Character.isISOControl(character)
                && !(multiline && (character == '\n' || character == '\r' || character == '\t')))) {
            throw failure(HttpStatus.BAD_REQUEST, field + " must contain at most " + limit + " valid characters.");
        }
        return stripped;
    }

    private String fingerprint(UUID tripId, NormalizedNote note) {
        record FingerprintPayload(UUID tripId, String title, String content) {}
        try {
            byte[] bytes = json.writeValueAsBytes(new FingerprintPayload(tripId, note.title(), note.content()));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static ResponseStatusException failure(HttpStatus status, String message) {
        log.warn("Journal note request rejected ({}): {}", status.value(), message);
        return new ResponseStatusException(status, message);
    }

    private record NormalizedNote(String title, String content) {}
}
