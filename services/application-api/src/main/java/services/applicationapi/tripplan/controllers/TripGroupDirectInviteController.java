package services.applicationapi.tripplan.controllers;

import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import services.applicationapi.tripplan.dto.DirectInviteRequest;
import services.applicationapi.tripplan.dto.DirectInviteSummary;
import services.applicationapi.tripplan.dto.InviteCandidate;
import services.applicationapi.tripplan.dto.ReceivedDirectInvite;
import services.applicationapi.tripplan.dto.TripGroupResponse;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.tripplan.service.tripgroup.TripGroupDirectInviteService;

/** Invitations by username (SCRUM-79). Admin actions live under the group, the invited user's under their own path. */
@RestController
public class TripGroupDirectInviteController {

    private static final String GROUP = "/api/trip-plan-groups/{groupId}";
    private static final String RECEIVED = "/api/trip-group-direct-invitations";

    private final TripGroupDirectInviteService service;

    public TripGroupDirectInviteController(TripGroupDirectInviteService service) {
        this.service = service;
    }

    @PostMapping(GROUP + "/direct-invitations")
    public ResponseEntity<DirectInviteSummary> invite(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID groupId,
                                                      @Valid @RequestBody DirectInviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(service.invite(groupId, currentUserId(jwt), request.username()));
    }

    @GetMapping(GROUP + "/direct-invitations")
    public ResponseEntity<List<DirectInviteSummary>> waiting(@AuthenticationPrincipal Jwt jwt,
                                                             @PathVariable UUID groupId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.listWaiting(groupId, currentUserId(jwt)));
    }

    @DeleteMapping(GROUP + "/direct-invitations/{inviteId}")
    public ResponseEntity<Void> cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID groupId,
                                       @PathVariable UUID inviteId) {
        service.cancel(groupId, inviteId, currentUserId(jwt));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping(GROUP + "/invite-candidates")
    public ResponseEntity<List<InviteCandidate>> candidates(@AuthenticationPrincipal Jwt jwt,
                                                            @PathVariable UUID groupId,
                                                            @RequestParam(defaultValue = "") String query) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.suggest(groupId, currentUserId(jwt), query));
    }

    @GetMapping(RECEIVED)
    public ResponseEntity<List<ReceivedDirectInvite>> received(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.listReceived(currentUserId(jwt)));
    }

    @GetMapping(RECEIVED + "/{inviteId}")
    public ResponseEntity<ReceivedDirectInvite> one(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID inviteId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.getReceived(inviteId, currentUserId(jwt)));
    }

    @PostMapping(RECEIVED + "/{inviteId}/accept")
    public ResponseEntity<TripGroupResponse> accept(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID inviteId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.accept(inviteId, currentUserId(jwt)));
    }

    @PostMapping(RECEIVED + "/{inviteId}/decline")
    public ResponseEntity<Void> decline(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID inviteId) {
        service.decline(inviteId, currentUserId(jwt));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private UUID currentUserId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) throw new TripPlanAuthenticationException();
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new TripPlanAuthenticationException();
        }
    }
}
