package services.applicationapi.tripplan.controllers;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import services.applicationapi.tripplan.dto.GroupChatLocationMessageRequest;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.tripplan.service.groupchat.GroupChatLocationService;

@RestController
@RequestMapping("/api/trip-plan-groups/{groupId}/chat/messages")
public class GroupChatLocationController {

    private final GroupChatLocationService locationService;

    public GroupChatLocationController(GroupChatLocationService locationService) {
        this.locationService = locationService;
    }

    @PostMapping("/locations")
    public ResponseEntity<GroupChatMessageResponse> sendLocation(@AuthenticationPrincipal Jwt jwt,
                                                                 @PathVariable UUID groupId,
                                                                 @Valid @RequestBody GroupChatLocationMessageRequest request) {

        String safeBody = request.body() == null ? "" : request.body().trim();

        GroupChatMessageResponse saved = locationService.sendLocation(
                groupId,
                userId(jwt),
                request.messageId(),
                safeBody,
                request.location(),
                request.replyToMessageId()
        );

        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(saved);
    }

    private UUID userId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) throw new TripPlanAuthenticationException();
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new TripPlanAuthenticationException();
        }
    }
}