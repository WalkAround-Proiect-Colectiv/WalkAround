package services.applicationapi.events.dto;

import java.time.Instant;
import java.util.List;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventType;
import services.applicationapi.events.recommendation.EventRecommendationService.RecommendedEventItem;

/**
 * A recommended upcoming event with a concise user-specific explanation.
 */
public record RecommendedEventResponse(
        String key,
        String localityKey,
        String title,
        Instant startsAt,
        boolean allDay,
        String whenText,
        String venueName,
        String address,
        Double latitude,
        Double longitude,
        String thumbnailUrl,
        List<TicketLinkDto> tickets,
        boolean interested,
        EventType eventType,
        String reason
) {

    public static RecommendedEventResponse of(RecommendedEventItem item) {
        CachedEvent event = item.event();
        List<TicketLinkDto> ticketDtos = event.tickets() == null
                ? List.of()
                : event.tickets().stream().map(TicketLinkDto::of).toList();
        return new RecommendedEventResponse(
                event.key(),
                item.localityKey(),
                event.title(),
                event.startsAt(),
                event.allDay(),
                event.whenText(),
                event.venueName(),
                event.address(),
                event.latitude(),
                event.longitude(),
                event.thumbnailUrl(),
                ticketDtos,
                item.interested(),
                EventType.classify(event.title(), event.description()),
                item.reason()
        );
    }
}
