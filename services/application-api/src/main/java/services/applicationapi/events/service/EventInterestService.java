package services.applicationapi.events.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import services.applicationapi.ai.core.RecommendationEngine;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.model.TicketLink;
import services.applicationapi.events.recommendation.EventInteractionRecorder;
import services.applicationapi.events.repository.EventInterestRepository;
import services.applicationapi.events.service.calendar.EventInterestCalendarSync;
import services.applicationapi.events.service.exceptions.EventNotFoundException;
import services.applicationapi.events.service.exceptions.EventsAuthenticationException;
import services.applicationapi.events.service.exceptions.InvalidEventRequestException;
import services.applicationapi.events.service.source.RawEventDetails;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

/**
 * Events a user marked as interesting.
 *
 * <p>Marking an event copies it into {@code event_interests} and synchronizes its calendar entry. Extra details come from
 * {@link EventDetailsEnrichmentService}, so marking an event the user already viewed costs zero extra
 * provider searches.
 */
@Service
public class EventInterestService {

    public static final String EVENT_RECOMMENDATIONS_TASK_NAME = "event-recommendations";

    private final EventInterestRepository interests;
    private final UserRepository users;
    private final EventsService eventsService;
    private final EventDetailsEnrichmentService enrichmentService;
    private final EventsProperties properties;
    private final EventInterestCalendarSync calendarSync;
    private final EventInteractionRecorder interactionRecorder;
    private final RecommendationEngine recommendationEngine;
    private final Clock clock;

    public EventInterestService(
            EventInterestRepository interests,
            UserRepository users,
            EventsService eventsService,
            EventDetailsEnrichmentService enrichmentService,
            EventsProperties properties,
            EventInterestCalendarSync calendarSync,
            EventInteractionRecorder interactionRecorder,
            RecommendationEngine recommendationEngine,
            Clock eventsClock
    ) {
        this.interests = interests;
        this.users = users;
        this.eventsService = eventsService;
        this.enrichmentService = enrichmentService;
        this.properties = properties;
        this.calendarSync = calendarSync;
        this.interactionRecorder = interactionRecorder;
        this.recommendationEngine = recommendationEngine;
        this.clock = eventsClock;
    }

    @Transactional(readOnly = true)
    public List<EventInterest> upcoming(UUID userId) {
        Instant now = clock.instant();
        return interests.findByUser_IdAndStartsAtAfterOrderByStartsAtAsc(
                userId, LocalDate.ofInstant(now, properties.timeZone()).atStartOfDay(properties.timeZone()).toInstant()
                        .minusSeconds(1));
    }

    @Transactional(readOnly = true)
    public Optional<EventInterest> find(UUID userId, String eventKey) {
        return interests.findByUser_IdAndEventKey(userId, eventKey);
    }

    /** Marks an event and synchronizes its calendar entry. */
    @Transactional
    public EventInterest mark(UUID userId, String localityKey, String eventKey) {
        Instant now = clock.instant();
        Optional<EventInterest> existing = interests.findByUser_IdAndEventKey(userId, eventKey);
        if (existing.isPresent()) {
            EventInterest interest = existing.get();
            EventInterest saved = interests.save(interest);
            calendarSync.upsert(saved);
            return saved;
        }
        CachedEvent event = eventsService.findEvent(localityKey, eventKey)
                .orElseThrow(EventNotFoundException::new);
        if (!event.startsAt().plus(EventListBuilder.STARTED_GRACE).isAfter(now)) {
            throw new InvalidEventRequestException("This event has already taken place");
        }
        User user = users.findById(userId).orElseThrow(EventsAuthenticationException::new);
        EventInterest interest = new EventInterest(user, eventKey, localityKey, snapshot(localityKey, event, now), now);
        EventInterest saved = interests.save(interest);
        calendarSync.upsert(saved);
        interactionRecorder.recordSaved(
                userId, eventKey, localityKey, saved.getTitle(), saved.getDescription(), saved.getVenueName());
        evictRecommendationsAfterCommit(userId);
        return saved;
    }

    @Transactional
    public void unmark(UUID userId, String eventKey) {
        interests.findByUser_IdAndEventKey(userId, eventKey).ifPresent(interest -> {
            interests.delete(interest);
            calendarSync.remove(interest);
            interactionRecorder.recordUnsaved(
                    userId,
                    eventKey,
                    interest.getLocalityKey(),
                    interest.getTitle(),
                    interest.getDescription(),
                    interest.getVenueName()
            );
            evictRecommendationsAfterCommit(userId);
        });
    }

    private void evictRecommendationsAfterCommit(UUID userId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    recommendationEngine.evictUser(userId, EVENT_RECOMMENDATIONS_TASK_NAME);
                }
            });
        } else {
            recommendationEngine.evictUser(userId, EVENT_RECOMMENDATIONS_TASK_NAME);
        }
    }

    private EventSnapshot snapshot(String localityKey, CachedEvent event, Instant now) {
        Optional<RawEventDetails> details = enrichmentService.enrich(localityKey, event).details();
        Instant startsAt = event.startsAt();
        boolean allDay = event.allDay();
        String whenText = event.whenText();
        String address = event.address();
        String description = event.description();
        List<TicketLink> tickets = event.tickets();
        if (details.isPresent()) {
            RawEventDetails extra = details.get();
            if (extra.when() != null) {
                Optional<EventDateParser.ParsedDate> parsed = EventDateParser.parse(
                        null, extra.when(), LocalDate.ofInstant(now, properties.timeZone()), properties.timeZone());
                if (parsed.isPresent()) {
                    startsAt = parsed.get().startsAt();
                    allDay = parsed.get().allDay();
                    whenText = extra.when();
                }
            }
            if (extra.address() != null && !extra.address().isEmpty()) {
                address = String.join(", ", extra.address());
            }
            if (extra.description() != null && !extra.description().isBlank()) {
                description = extra.description();
            }
            if (extra.tickets() != null && !extra.tickets().isEmpty()) {
                tickets = EventListBuilder.mergeTicketLinks(extra.tickets(), tickets);
            }
        }
        TicketLink ticket = tickets == null || tickets.isEmpty() ? null : tickets.getFirst();
        return new EventSnapshot(
                event.title(), startsAt, allDay, whenText, event.venueName(), address, description,
                event.thumbnailUrl(), ticket == null ? null : ticket.source(), ticket == null ? null : ticket.url());
    }
}
