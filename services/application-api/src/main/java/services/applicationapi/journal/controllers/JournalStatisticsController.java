package services.applicationapi.journal.controllers;

import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.dto.JournalStatistics;
import services.applicationapi.journal.repository.JournalStatisticsRepository;

@RestController
@RequestMapping("/api/journal/statistics")
public class JournalStatisticsController {
    private final JournalStatisticsRepository statistics;

    public JournalStatisticsController(JournalStatisticsRepository statistics) {
        this.statistics = statistics;
    }

    @GetMapping
    public ResponseEntity<JournalStatistics> get(@AuthenticationPrincipal Jwt jwt) {
        UUID owner;
        try { owner = UUID.fromString(jwt.getSubject()); }
        catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(statistics.get(owner));
    }
}
