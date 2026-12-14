package services.applicationapi.journal.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.dto.JournalDay;
import services.applicationapi.journal.dto.JournalDayRequest;
import services.applicationapi.journal.repository.JournalDayRepository;
import services.applicationapi.journal.repository.JournalTripRepository;
import tools.jackson.databind.ObjectMapper;

@Service
public class JournalDayServiceImpl implements JournalDayService {
    private static final Logger log = LoggerFactory.getLogger(JournalDayServiceImpl.class);

    private final JournalDayRepository days;
    private final JournalTripRepository trips;
    private final JournalCoverImageProcessor images;
    private final JournalCoverImageStorage storage;
    private final TransactionTemplate transactions;
    private final ObjectMapper json;

    public JournalDayServiceImpl(JournalDayRepository days, JournalTripRepository trips,
                                 JournalCoverImageProcessor images, JournalCoverImageStorage storage,
                                 TransactionTemplate transactions, ObjectMapper json) {
        this.days = days;
        this.trips = trips;
        this.images = images;
        this.storage = storage;
        this.transactions = transactions;
        this.json = json;
    }

    @Override
    @Transactional(readOnly = true)
    public List<JournalDay> list(UUID owner, UUID tripId) {
        requireTrip(owner, tripId);
        return days.list(owner, tripId).stream().map(this::withCover).toList();
    }

    @Override
    @Transactional
    public JournalDay create(UUID owner, UUID tripId, JournalDayRequest request) {
        if (!trips.lockOwner(owner)) {
            throw new JournalDayException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        var trip = requireTrip(owner, tripId).trip();
        UUID requestId = request.requestId() == null ? UUID.randomUUID() : request.requestId();
        LocalDateTime occurredAt = request.occurredAt() == null
                ? trip.startDate().atTime(12, 0) : request.occurredAt();
        var prepared = new JournalDayRequest(requestId, request.title(), request.description(),
                occurredAt, optionalText(request.locationName()), optionalText(request.locationDetail()),
                request.latitude(), request.longitude());
        validate(prepared, trip.startDate(), trip.endDate());
        String fingerprint = fingerprint(request);
        var existing = request.requestId() == null ? Optional.<JournalDayRepository.Stored>empty()
                : days.find(owner, tripId, requestId);
        if (existing.isPresent()) {
            if (!existing.get().fingerprint().equals(fingerprint)) {
                throw new JournalDayException(HttpStatus.CONFLICT, "This save request was already used.");
            }
            return withCover(existing.get());
        }
        try {
            days.create(tripId, prepared, fingerprint);
        } catch (DataIntegrityViolationException exception) {
            log.warn("Journal day insert conflict for trip {}", tripId);
            throw new JournalDayException(HttpStatus.CONFLICT, "This day could not be saved. Refresh and try again.");
        }
        log.info("Journal day {} created for trip {}", requestId, tripId);
        return withCover(days.find(owner, tripId, requestId).orElseThrow());
    }

    @Override
    @Transactional
    public JournalDay update(UUID owner, UUID tripId, UUID dayId, JournalDayRequest request) {
        requireDay(owner, tripId, dayId);
        if (!trips.lockOwner(owner)) {
            throw new JournalDayException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        var current = requireDay(owner, tripId, dayId).day();
        var trip = requireTrip(owner, tripId).trip();
        if (request.requestId() != null && !dayId.equals(request.requestId())) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "The day ID does not match this request.");
        }
        var prepared = new JournalDayRequest(dayId, request.title(), request.description(),
                request.occurredAt() == null ? current.occurredAt() : request.occurredAt(),
                optionalText(request.locationName()), optionalText(request.locationDetail()),
                request.latitude(), request.longitude());
        validate(prepared, trip.startDate(), trip.endDate());
        try {
            if (days.update(owner, tripId, dayId, prepared) != 1) {
                throw new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found.");
            }
        } catch (DataIntegrityViolationException exception) {
            log.warn("Journal day update conflict for trip {} and day {}", tripId, dayId);
            throw new JournalDayException(HttpStatus.CONFLICT, "This day could not be updated. Refresh and try again.");
        }
        log.info("Journal day {} updated for trip {}", dayId, tripId);
        return withCover(requireDay(owner, tripId, dayId));
    }

    @Override
    public JournalDay uploadCover(UUID owner, UUID tripId, UUID dayId, MultipartFile file) {
        requireDay(owner, tripId, dayId);
        byte[] raw;
        try {
            raw = file == null ? new byte[0] : file.getBytes();
        } catch (IOException exception) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Could not read the selected cover image.");
        }
        byte[] jpeg = images.process(raw);
        var uploaded = storage.upload(owner, tripId, UUID.randomUUID(), jpeg);
        JournalDayRepository.Stored previous;
        try {
            previous = transactions.execute(status -> {
                var current = requireDay(owner, tripId, dayId);
                days.updateCover(tripId, dayId, uploaded.fileId(), uploaded.filePath());
                return current;
            });
        } catch (RuntimeException exception) {
            storage.delete(uploaded.fileId());
            throw exception;
        }
        if (previous != null && previous.coverFileId() != null) {
            storage.delete(previous.coverFileId());
        }
        log.info("Cover image uploaded for journal day {}", dayId);
        return withCover(requireDay(owner, tripId, dayId));
    }

    @Override
    public JournalDay removeCover(UUID owner, UUID tripId, UUID dayId) {
        var previous = transactions.execute(status -> {
            var current = requireDay(owner, tripId, dayId);
            days.updateCover(tripId, dayId, null, null);
            return current.coverFileId();
        });
        if (previous != null) storage.delete(previous);
        log.info("Cover image removed from journal day {}", dayId);
        return withCover(requireDay(owner, tripId, dayId));
    }

    @Override
    public void delete(UUID owner, UUID tripId, UUID dayId) {
        String coverFileId = transactions.execute(status -> {
            requireDay(owner, tripId, dayId);
            if (!trips.lockOwner(owner)) {
                throw new JournalDayException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
            }
            var current = requireDay(owner, tripId, dayId);
            if (days.delete(owner, tripId, dayId) != 1) {
                throw new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found.");
            }
            return current.coverFileId();
        });
        if (coverFileId != null) storage.delete(coverFileId);
        log.info("Journal day {} deleted from trip {}", dayId, tripId);
    }

    private void validate(JournalDayRequest request, LocalDate start, LocalDate end) {
        if (request.occurredAt() == null || request.occurredAt().toLocalDate().isBefore(start)
                || request.occurredAt().toLocalDate().isAfter(end)) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Choose a date within this trip.");
        }
        boolean hasLocation = request.locationName() != null;
        boolean hasCoordinates = request.latitude() != null || request.longitude() != null;
        if (hasLocation != hasCoordinates || (!hasLocation && request.locationDetail() != null)
                || (hasLocation && (request.latitude() == null || !Double.isFinite(request.latitude())
                || request.latitude() < -90 || request.latitude() > 90 || request.longitude() == null
                || !Double.isFinite(request.longitude()) || request.longitude() < -180
                || request.longitude() > 180))) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Choose a valid location from the suggestions.");
        }
        if (hasControl(request.title(), false) || hasControl(request.locationName(), false)
                || hasControl(request.locationDetail(), false) || hasControl(request.description(), true)) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Remove unsupported characters from the day details.");
        }
    }

    private boolean hasControl(String value, boolean multiline) {
        return value != null && value.codePoints().anyMatch(character -> Character.isISOControl(character)
                && !(multiline && (character == '\n' || character == '\r' || character == '\t')));
    }

    private String optionalText(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private JournalTripRepository.Stored requireTrip(UUID owner, UUID tripId) {
        return trips.find(owner, tripId)
                .orElseThrow(() -> new JournalDayException(HttpStatus.NOT_FOUND, "Journal trip not found."));
    }

    private JournalDayRepository.Stored requireDay(UUID owner, UUID tripId, UUID dayId) {
        return days.find(owner, tripId, dayId)
                .orElseThrow(() -> new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found."));
    }

    private JournalDay withCover(JournalDayRepository.Stored stored) {
        JournalDay day = stored.day();
        return new JournalDay(day.id(), day.tripId(), day.title(), day.description(), day.occurredAt(),
                day.locationName(), day.locationDetail(), day.latitude(), day.longitude(), day.createdAt(),
                storage.imageUrl(stored.coverPath()), storage.thumbnailUrl(stored.coverPath()));
    }

    private String fingerprint(JournalDayRequest request) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(json.writeValueAsBytes(request)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
