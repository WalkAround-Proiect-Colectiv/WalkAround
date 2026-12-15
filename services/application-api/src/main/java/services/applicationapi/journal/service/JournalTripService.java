package services.applicationapi.journal.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.country.repository.CountryRepository;
import services.applicationapi.journal.dto.*;
import services.applicationapi.journal.repository.JournalTripRepository;
import services.applicationapi.journal.repository.JournalDayRepository;
import services.applicationapi.tripplan.dto.TripPlanResponse;
import services.applicationapi.tripplan.service.exceptions.InvalidFlightSearchException;
import services.applicationapi.tripplan.service.exceptions.TripPlanNotFoundException;
import services.applicationapi.tripplan.service.flightsearch.DestinationCityValidator;
import services.applicationapi.tripplan.service.savedplan.SavedTripPlanService;
import services.applicationapi.tripplan.service.utils.CityNameNormalizer;
import tools.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Service
public class JournalTripService {
    private static final Logger log = LoggerFactory.getLogger(JournalTripService.class);

    public record Page(List<JournalTrip> items, Integer nextPage) {}
    private final JournalTripRepository trips;
    private final JournalDayRepository days;
    private final SavedTripPlanService plans;
    private final CountryRepository countries;
    private final DestinationCityValidator cities;
    private final Clock clock;
    private final ObjectMapper json;
    private final JournalCoverImageProcessor coverProcessor;
    private final JournalCoverImageStorage coverStorage;
    private final TransactionTemplate transactions;

    public JournalTripService(JournalTripRepository trips, SavedTripPlanService plans, CountryRepository countries,
                              DestinationCityValidator cities, @Qualifier("journalClock") Clock clock, ObjectMapper json) {
        this(trips, plans, countries, cities, clock, json, null, null, null, null);
    }

    @Autowired
    public JournalTripService(
            JournalTripRepository trips,
            SavedTripPlanService plans,
            CountryRepository countries,
            DestinationCityValidator cities,
            @Qualifier("journalClock") Clock clock,
            ObjectMapper json,
            JournalCoverImageProcessor coverProcessor,
            JournalCoverImageStorage coverStorage,
            TransactionTemplate transactions,
            JournalDayRepository days
    ) {
        this.trips = trips;
        this.days = days;
        this.plans = plans;
        this.countries = countries;
        this.cities = cities;
        this.clock = clock;
        this.json = json;
        this.coverProcessor = coverProcessor;
        this.coverStorage = coverStorage;
        this.transactions = transactions;
    }

    public LocalDate today() { return LocalDate.now(clock); }

    @Transactional(readOnly = true)
    public Page list(UUID owner, int page) {
        return list(owner, page, null);
    }

    @Transactional(readOnly = true)
    public Page list(UUID owner, int page, String query) {
        if (page < 0 || page > 100000) throw failure(HttpStatus.BAD_REQUEST, "Invalid journal page.");
        String normalizedQuery = normalizeQuery(query);
        var rows = normalizedQuery == null
                ? trips.listStored(owner, page)
                : trips.searchStored(owner, normalizedQuery, page);
        return new Page(
                rows.stream().limit(20).map(this::withCoverUrls).toList(),
                rows.size() > 20 ? page + 1 : null
        );
    }

    @Transactional(readOnly = true)
    public JournalTrip get(UUID owner, UUID id) {
        return withCoverUrls(required(owner, id));
    }

    @Transactional
    public JournalTrip create(UUID owner, JournalTripRequest request) {
        if (!trips.lockOwner(owner)) throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        String fingerprint = fingerprint(request);
        var existing = trips.find(owner, request.requestId());
        if (existing.isPresent()) {
            if (!existing.get().fingerprint().equals(fingerprint)) {
                throw failure(HttpStatus.CONFLICT, "This save request was already used. Please try saving again.");
            }
            return withCoverUrls(existing.get());
        }
        TripPlanResponse source = null;
        if (request.sourcePlanId() != null) {
            try { source = plans.get(owner, request.sourcePlanId()); }
            catch (TripPlanNotFoundException exception) { throw failure(HttpStatus.NOT_FOUND, "Personal saved plan not found."); }
            if (source.groupId() != null) throw failure(HttpStatus.NOT_FOUND, "Personal saved plan not found.");
        }
        var prepared = prepare(request, source, null);
        try { return trips.create(owner, prepared, fingerprint); }
        catch (DataIntegrityViolationException exception) {
            throw failure(HttpStatus.CONFLICT, "The trip could not be saved. Refresh and try again.");
        }
    }

    @Transactional
    public JournalTrip update(UUID owner, UUID id, JournalTripRequest request) {
        required(owner, id);
        if (!trips.lockOwner(owner)) throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        var current = required(owner, id);
        if (!id.equals(request.requestId()) || request.sourcePlanId() != null || request.startMode() != null || request.keepNights() != null) {
            throw failure(HttpStatus.BAD_REQUEST, "Edit this journal trip independently of its source plan.");
        }
        var prepared = prepare(request, null, current.trip());
        if (days != null && days.hasDayOutside(id, prepared.startDate(), prepared.endDate())) {
            throw failure(HttpStatus.CONFLICT, "The new trip dates would leave a journal day outside the trip.");
        }
        return attachCoverUrls(trips.update(owner, prepared), current.coverImageFilePath());
    }

    public JournalTrip uploadCoverImage(UUID owner, UUID id, MultipartFile file) {
        if (coverProcessor == null || coverStorage == null) {
            throw failure(HttpStatus.SERVICE_UNAVAILABLE, "Cover image storage is not configured.");
        }
        required(owner, id);
        byte[] rawBytes;
        try {
            rawBytes = file == null ? new byte[0] : file.getBytes();
        } catch (IOException exception) {
            throw failure(HttpStatus.BAD_REQUEST, "Could not read uploaded cover image.");
        }
        byte[] processedJpeg = coverProcessor.process(rawBytes);
        UUID imageId = UUID.randomUUID();
        var storedCover = coverStorage.upload(owner, id, imageId, processedJpeg);

        record Result(JournalTripRepository.Stored updated, String previousFileId) {}
        Result result;
        try {
            result = executeInTransaction(() -> {
                var current = required(owner, id);
                trips.updateCoverImage(owner, id, storedCover.fileId(), storedCover.filePath());
                return new Result(required(owner, id), current.coverImageFileId());
            });
        } catch (RuntimeException exception) {
            coverStorage.delete(storedCover.fileId());
            throw exception;
        }
        if (result.previousFileId() != null && !result.previousFileId().equals(storedCover.fileId())) {
            coverStorage.delete(result.previousFileId());
        }
        return withCoverUrls(result.updated());
    }

    public JournalTrip deleteCoverImage(UUID owner, UUID id) {
        record Result(JournalTripRepository.Stored updated, String previousFileId) {}
        Result result = executeInTransaction(() -> {
            var current = required(owner, id);
            trips.updateCoverImage(owner, id, null, null);
            return new Result(required(owner, id), current.coverImageFileId());
        });
        if (result.previousFileId() != null && coverStorage != null) {
            coverStorage.delete(result.previousFileId());
        }
        return withCoverUrls(result.updated());
    }

    public void delete(UUID owner, UUID id) {
        record Covers(String tripCover, List<String> dayCovers) {}
        Covers covers = executeInTransaction(() -> {
            required(owner, id);
            if (!trips.lockOwner(owner)) throw failure(HttpStatus.UNAUTHORIZED, "Please sign in again.");
            var current = required(owner, id);
            var dayCovers = days == null ? List.<String>of() : days.fileIdsForTrip(id);
            if (trips.delete(owner, id) == 0) {
                throw failure(HttpStatus.NOT_FOUND, "Journal trip not found.");
            }
            return new Covers(current.coverImageFileId(), dayCovers);
        });
        if (coverStorage != null) {
            if (covers.tripCover() != null) coverStorage.delete(covers.tripCover());
            covers.dayCovers().forEach(coverStorage::delete);
        }
    }

    private <T> T executeInTransaction(java.util.function.Supplier<T> action) {
        if (transactions == null) {
            return action.get();
        }
        return transactions.execute(status -> action.get());
    }

    private JournalTrip withCoverUrls(JournalTripRepository.Stored stored) {
        return attachCoverUrls(stored.trip(), stored.coverImageFilePath());
    }

    private JournalTrip attachCoverUrls(JournalTrip base, String path) {
        if (path == null || path.isBlank() || coverStorage == null) {
            return base;
        }
        return new JournalTrip(
                base.id(), base.title(), base.description(), base.destinationCity(),
                base.countryCode(), base.countryName(), base.startDate(), base.endDate(),
                base.sourcePlanId(), base.createdAt(), base.updatedAt(),
                coverStorage.imageUrl(path),
                coverStorage.thumbnailUrl(path)
        );
    }

    private JournalTrip prepare(JournalTripRequest request, TripPlanResponse source, JournalTrip current) {
        String title = text(request.title(), 120, false, "Trip name");
        String description = text(request.description(), 2000, true, "Description");
        String code = request.countryCode().toUpperCase(Locale.ROOT);
        var country = countries.findByCode(code).orElseThrow(() -> failure(HttpStatus.BAD_REQUEST, "Choose a destination from the planner's supported EU countries."));
        String city = CityNameNormalizer.toLookupName(text(request.destinationCity(), 100, false, "Destination"));
        if (source != null && code.equals(source.countryCode()) && sameCity(city, source.destinationCity())) {
            city = source.destinationCity();
        } else if (current != null && code.equals(current.countryCode()) && sameCity(city, current.destinationCity())) {
            city = current.destinationCity();
        } else {
            try { city = cities.validate(city, code).name(); }
            catch (InvalidFlightSearchException exception) {
                log.warn("Destination validation failed for city='{}', country='{}': {}", city, code, exception.getMessage());
                throw failure(HttpStatus.BAD_REQUEST, "The destination city was not found in the selected country.");
            }
        }
        var window = source == null ? null : new JournalDates.PlanWindow(source.departureFrom().toLocalDate(), source.departureUntil().toLocalDate(), source.stayingNights());
        var dates = JournalDates.resolve(request.startDate(), request.endDate(), window, request.startMode(), request.keepNights());
        return new JournalTrip(request.requestId(), title, description, city, code, country.getName(), dates.start(), dates.end(),
                current != null ? current.sourcePlanId() : request.sourcePlanId(), null, null);
    }

    private JournalTripRepository.Stored required(UUID owner, UUID id) {
        return trips.find(owner, id).orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "Journal trip not found."));
    }

    private boolean sameCity(String left, String right) {
        return left.equalsIgnoreCase(CityNameNormalizer.toLookupName(right));
    }

    private String text(String value, int limit, boolean multiline, String field) {
        if (value == null || value.isBlank() || value.strip().length() > limit
                || value.codePoints().anyMatch(character -> Character.isISOControl(character)
                && !(multiline && (character == '\n' || character == '\r' || character == '\t')))) {
            throw failure(HttpStatus.BAD_REQUEST, field + " must contain 1 to " + limit + " valid characters.");
        }
        return value.strip();
    }

    private String normalizeQuery(String query) {
        if (query == null || query.isBlank()) return null;
        String stripped = query.strip();
        if (stripped.length() > 120 || stripped.codePoints().anyMatch(Character::isISOControl)) {
            throw failure(HttpStatus.BAD_REQUEST, "Search query must contain 1 to 120 valid characters.");
        }
        return stripped;
    }

    private String fingerprint(JournalTripRequest request) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(request))); }
        catch (NoSuchAlgorithmException exception) { throw new IllegalStateException(exception); }
    }

    private static ResponseStatusException failure(HttpStatus status, String message) {
        log.warn("Journal request rejected ({}): {}", status.value(), message);
        return new ResponseStatusException(status, message);
    }
}
