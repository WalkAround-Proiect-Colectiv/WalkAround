package services.applicationapi.journal.controllers;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.repository.JournalWishListRepository;
import services.applicationapi.journal.service.JournalWishListService;

@RestController
@RequestMapping("/api/journal/wish-list/cities")
public class JournalWishListController {
    public record AddCity(String city, String countryCode) {}

    private final JournalWishListService wishList;

    public JournalWishListController(JournalWishListService wishList) {
        this.wishList = wishList;
    }

    @GetMapping
    public ResponseEntity<List<JournalWishListRepository.City>> list(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(wishList.list(owner(jwt)));
    }

    @PostMapping
    public ResponseEntity<JournalWishListRepository.City> add(@AuthenticationPrincipal Jwt jwt,
                                                               @RequestBody AddCity request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                wishList.add(owner(jwt), request == null ? null : request.city(),
                        request == null ? null : request.countryCode()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        wishList.remove(owner(jwt), id);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private UUID owner(Jwt jwt) {
        try { return UUID.fromString(jwt.getSubject()); }
        catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }
}
