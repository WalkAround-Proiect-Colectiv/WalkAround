package services.applicationapi.tripplan.controllers;

import services.applicationapi.tripplan.dto.GroupChatMediaPage;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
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
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.dto.*;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.tripplan.service.groupchat.GroupChatService;

@RestController
@RequestMapping("/api/trip-plan-groups/{groupId}/chat")
public class GroupChatController {

    private final GroupChatService chat;

    public GroupChatController(GroupChatService chat) {
        this.chat = chat;
    }

    @PostMapping("/messages")
    public ResponseEntity<GroupChatMessageResponse> send(@AuthenticationPrincipal Jwt jwt,
                                                         @PathVariable UUID groupId,
                                                         @Valid @RequestBody GroupChatMessageRequest request) {
        GroupChatMessageResponse saved = chat.send(groupId, userId(jwt), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(saved);
    }

    @PostMapping("/messages/forward")
    public ResponseEntity<GroupChatMessageResponse> forward(@AuthenticationPrincipal Jwt jwt,
                                                            @PathVariable UUID groupId,
                                                            @Valid @RequestBody ForwardGroupChatMessageRequest request) {
        GroupChatMessageResponse saved = chat.forward(groupId, userId(jwt), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(saved);
    }

    @PostMapping(path = "/messages/images", consumes = "multipart/form-data")
    public ResponseEntity<GroupChatMessageResponse> sendImage(@AuthenticationPrincipal Jwt jwt,
                                                              @PathVariable UUID groupId,
                                                              @RequestParam UUID messageId,
                                                              @RequestParam(required = false) String caption,
                                                              @RequestParam(required = false) UUID replyToMessageId,
                                                              @RequestPart("image") MultipartFile image) {
        GroupChatMessageResponse saved = chat.sendImage(groupId, userId(jwt), messageId, caption, image, replyToMessageId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(saved);
    }

    @GetMapping("/messages/{messageId}/image-url")
    public ResponseEntity<GroupChatImageResponse> imageUrl(@AuthenticationPrincipal Jwt jwt,
                                                           @PathVariable UUID groupId,
                                                           @PathVariable UUID messageId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.imageUrl(groupId, userId(jwt), messageId));
    }

    @PostMapping(path = "/messages/videos", consumes = "multipart/form-data")
    public ResponseEntity<GroupChatMessageResponse> sendVideo(@AuthenticationPrincipal Jwt jwt,
                                                              @PathVariable UUID groupId,
                                                              @RequestParam UUID messageId,
                                                              @RequestParam(required = false) String caption,
                                                              @RequestParam(required = false) UUID replyToMessageId,
                                                              @RequestPart("video") MultipartFile video) {
        GroupChatMessageResponse saved = chat.sendVideo(groupId, userId(jwt), messageId, caption, video, replyToMessageId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(saved);
    }

    @GetMapping("/messages/{messageId}/video-url")
    public ResponseEntity<GroupChatVideoResponse> videoUrl(@AuthenticationPrincipal Jwt jwt,
                                                           @PathVariable UUID groupId,
                                                           @PathVariable UUID messageId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.videoUrl(groupId, userId(jwt), messageId));
    }

    @GetMapping("/messages")
    public ResponseEntity<List<GroupChatMessageResponse>> messages(@AuthenticationPrincipal Jwt jwt,
                                                                   @PathVariable UUID groupId,
                                                                   @RequestParam(required = false) Long afterSequence,
                                                                   @RequestParam(required = false) Long beforeSequence,
                                                                   @RequestParam(required = false) Integer limit) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.messages(groupId, userId(jwt), afterSequence, beforeSequence, limit));
    }

    @PostMapping("/messages/{messageId}/votes")
    public ResponseEntity<GroupChatMessageResponse> vote(@AuthenticationPrincipal Jwt jwt,
                                                         @PathVariable UUID groupId,
                                                         @PathVariable UUID messageId,
                                                         @Valid @RequestBody GroupChatPollVoteRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.vote(groupId, userId(jwt), messageId, request));
    }

    @PutMapping("/messages/{messageId}/poll/closure")
    public ResponseEntity<GroupChatMessageResponse> closePoll(@AuthenticationPrincipal Jwt jwt,
                                                              @PathVariable UUID groupId,
                                                              @PathVariable UUID messageId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.closePoll(groupId, userId(jwt), messageId));
    }

    @GetMapping("/events/cursor")
    public ResponseEntity<GroupChatCursorResponse> eventCursor(@AuthenticationPrincipal Jwt jwt,
                                                                @PathVariable UUID groupId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new GroupChatCursorResponse(chat.eventCursor(groupId, userId(jwt))));
    }

    @GetMapping("/events")
    public ResponseEntity<List<GroupChatEventResponse>> events(@AuthenticationPrincipal Jwt jwt,
                                                               @PathVariable UUID groupId,
                                                               @RequestParam long afterEventSequence,
                                                               @RequestParam(required = false) Integer limit) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.events(groupId, userId(jwt), afterEventSequence, limit));
    }

    @GetMapping("/media")
    public ResponseEntity<GroupChatMediaPage> media(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID groupId, @RequestParam String type,
            @RequestParam(required = false) Long beforeSequence, @RequestParam(required = false) Integer limit) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(chat.media(groupId, userId(jwt), type, beforeSequence, limit));
    }

    @GetMapping("/socket-ticket")
    public ResponseEntity<GroupChatSocketTicket> socketTicket(@AuthenticationPrincipal Jwt jwt,
                                                              @PathVariable UUID groupId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(chat.socketTicket(groupId, userId(jwt)));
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
