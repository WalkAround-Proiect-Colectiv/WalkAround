package services.applicationapi.calendar.controllers;

import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import services.applicationapi.calendar.dto.CalendarActivityResponse;
import services.applicationapi.calendar.dto.CalendarReminderSettings;
import services.applicationapi.calendar.dto.CreateCalendarActivityRequest;
import services.applicationapi.calendar.service.CalendarActivityService;
import services.applicationapi.calendar.service.CalendarAuthenticationException;

@RestController
@RequestMapping("/api/calendar/activities")
public class CalendarActivityController {

    private final CalendarActivityService activities;

    public CalendarActivityController(CalendarActivityService activities) {
        this.activities = activities;
    }

    @GetMapping
    public ResponseEntity<List<CalendarActivityResponse>> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant until
    ) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(activities.list(userId(jwt), from, until));
    }

    @PostMapping
    public ResponseEntity<CalendarActivityResponse> create(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateCalendarActivityRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(activities.create(userId(jwt), request));
    }

    @PutMapping("/{id}/reminders")
    public ResponseEntity<CalendarActivityResponse> updateReminders(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CalendarReminderSettings settings
    ) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(activities.updateReminders(userId(jwt), id, settings));
    }

    private UUID userId(Jwt jwt) {
        try {
            if (jwt != null && jwt.getSubject() != null) return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException ignored) {
            // Invalid principals cannot access calendar data.
        }
        throw new CalendarAuthenticationException();
    }
}
