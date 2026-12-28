package services.applicationapi.events.recommendation;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Append-only interaction history row ({@code VIEWED}, {@code SAVED}, {@code UNSAVED})
 * used to build user affinity signals for event recommendations.
 */
@Entity
@Table(name = "event_interactions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class EventInteraction {

    private static final int MAX_EVENT_KEY_LENGTH = 64;
    private static final int MAX_LOCALITY_KEY_LENGTH = 200;
    private static final int MAX_CATEGORIES_LENGTH = 300;
    private static final int MAX_TITLE_LENGTH = 300;

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "event_key", nullable = false, length = MAX_EVENT_KEY_LENGTH)
    private String eventKey;

    @Column(name = "locality_key", nullable = false, length = MAX_LOCALITY_KEY_LENGTH)
    private String localityKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "interaction_type", nullable = false, length = 16)
    private EventInteractionType interactionType;

    @Column(name = "categories", length = MAX_CATEGORIES_LENGTH)
    private String categories;

    @Column(name = "title", length = MAX_TITLE_LENGTH)
    private String title;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    public EventInteraction(
            UUID userId,
            String eventKey,
            String localityKey,
            EventInteractionType interactionType,
            String categories,
            String title,
            Instant occurredAt
    ) {
        this.id = UUID.randomUUID();
        this.userId = Objects.requireNonNull(userId, "userId must not be null");
        this.eventKey = truncate(Objects.requireNonNull(eventKey, "eventKey must not be null"), MAX_EVENT_KEY_LENGTH);
        this.localityKey = truncate(Objects.requireNonNull(localityKey, "localityKey must not be null"), MAX_LOCALITY_KEY_LENGTH);
        this.interactionType = Objects.requireNonNull(interactionType, "interactionType must not be null");
        this.categories = truncate(categories, MAX_CATEGORIES_LENGTH);
        this.title = truncate(title, MAX_TITLE_LENGTH);
        this.occurredAt = Objects.requireNonNull(occurredAt, "occurredAt must not be null");
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
