package services.applicationapi.events.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;
import services.applicationapi.events.model.EventInterest;

public interface EventInterestRepository extends Repository<EventInterest, UUID> {

    EventInterest save(EventInterest interest);

    void delete(EventInterest interest);

    Optional<EventInterest> findByUser_IdAndEventKey(UUID userId, String eventKey);

    List<EventInterest> findByUser_IdAndStartsAtAfterOrderByStartsAtAsc(UUID userId, Instant after);

    List<EventInterest> findByUser_IdOrderByCreatedAtDesc(UUID userId);

}
