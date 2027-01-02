package services.applicationapi.events.recommendation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventInteractionRepository extends JpaRepository<EventInteraction, UUID> {

    List<EventInteraction> findByUserIdAndOccurredAtGreaterThanEqualOrderByOccurredAtDesc(
            UUID userId,
            Instant since,
            Pageable pageable
    );

    boolean existsByUserIdAndEventKeyAndInteractionTypeAndOccurredAtGreaterThanEqualAndOccurredAtLessThan(
            UUID userId,
            String eventKey,
            EventInteractionType interactionType,
            Instant startInclusive,
            Instant endExclusive
    );
}
