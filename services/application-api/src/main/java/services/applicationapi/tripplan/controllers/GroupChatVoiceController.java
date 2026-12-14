package services.applicationapi.tripplan.controllers;

import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.tripplan.service.groupchat.GroupChatVoiceService;

@RestController
@RequestMapping("/api/trip-plan-groups/{groupId}/chat/messages")
public class GroupChatVoiceController {

    private final GroupChatVoiceService voiceMessages;

    public GroupChatVoiceController(GroupChatVoiceService voiceMessages) {
        this.voiceMessages = voiceMessages;
    }

    @PostMapping(path = "/voice", consumes = "multipart/form-data")
    public ResponseEntity<GroupChatMessageResponse> upload(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID groupId,
            @RequestParam UUID messageId,
            @RequestParam Integer durationSeconds,
            @RequestParam(required = false) UUID replyToMessageId,
            @RequestPart("audio") MultipartFile audio
    ) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(voiceMessages.send(groupId, userId(jwt), messageId, audio, durationSeconds, replyToMessageId));
    }

    @GetMapping("/{messageId}/voice-url")
    public ResponseEntity<GroupChatVoiceService.PlaybackLink> playback(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID groupId,
            @PathVariable UUID messageId
    ) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(voiceMessages.playbackLink(groupId, userId(jwt), messageId));
    }

    private UUID userId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new TripPlanAuthenticationException();
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new TripPlanAuthenticationException();
        }
    }
}
