package services.applicationapi.calendar.service;

import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.repository.CalendarSyncedActivityRepository;

@Service
public class CalendarActivityLookupImpl implements CalendarActivityLookup {

    private final CalendarSyncedActivityRepository activities;

    public CalendarActivityLookupImpl(CalendarSyncedActivityRepository activities) {
        this.activities = activities;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CalendarSyncedActivity> find(UUID userId, String source, String sourceActivityId) {
        return activities.findByIdentity(userId, source, sourceActivityId);
    }
}
