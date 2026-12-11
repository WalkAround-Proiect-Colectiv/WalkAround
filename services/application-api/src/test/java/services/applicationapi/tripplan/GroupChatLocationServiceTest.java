package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.controllers.GroupChatLocationController;
import services.applicationapi.tripplan.controllers.exceptionhandlers.GroupChatExceptionHandler;
import services.applicationapi.tripplan.dto.GroupChatLocationRequest;
import services.applicationapi.tripplan.dto.GroupChatLocationResponse;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.model.GroupChatLocation;
import services.applicationapi.tripplan.model.GroupChatMessage;
import services.applicationapi.tripplan.repository.GroupChatImageRepository;
import services.applicationapi.tripplan.repository.GroupChatLocationRepository;
import services.applicationapi.tripplan.repository.GroupChatPollRepository;
import services.applicationapi.tripplan.repository.GroupChatRepository;
import services.applicationapi.tripplan.repository.GroupChatVideoRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.service.exceptions.GroupChatConflictException;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageStorage;
import services.applicationapi.tripplan.service.groupchat.GroupChatLocationServiceImpl;
import services.applicationapi.tripplan.service.groupchat.GroupChatVideoStorage;
import tools.jackson.databind.ObjectMapper;

class GroupChatLocationServiceTest {

    private GroupChatRepository messages;
    private GroupChatLocationRepository locations;
    private TripPlanGroupMemberRepository members;
    private GroupChatLocationServiceImpl service;

    @BeforeEach
    void setup() {
        messages = mock(GroupChatRepository.class);
        locations = mock(GroupChatLocationRepository.class);
        members = mock(TripPlanGroupMemberRepository.class);
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        GroupChatProperties properties = new GroupChatProperties(
                "trip-group-chat-topic", 6, 50, 2000, 10, 100,
                5_242_880L, 16_000_000L, 1600, 20_971_520L, 180,
                Duration.ofMinutes(5), 1000L, 50, Duration.ofSeconds(5), Duration.ofMinutes(1));
        service = new GroupChatLocationServiceImpl(
                messages, locations, mock(GroupChatPollRepository.class),
                mock(GroupChatImageRepository.class), mock(GroupChatVideoRepository.class),
                mock(GroupChatImageStorage.class), mock(GroupChatVideoStorage.class),
                txManager, members, properties, new ObjectMapper());
    }

    @Test
    void sendLocationSavesMessageLocationAndOutboxPayload() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-08T10:00:00Z");

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(messages.findById(messageId)).thenReturn(Optional.empty());
        when(messages.findById(parentId)).thenReturn(Optional.of(
                new GroupChatMessage(parentId, groupId, 1L, userId, "Ana", "Where?", "TEXT", now, null)));
        when(messages.insert(eq(messageId), eq(groupId), eq(userId), eq("Meet here"), eq("LOCATION"), any(), eq(parentId)))
                .thenReturn(new GroupChatMessage(messageId, groupId, 2L, userId, "Ana", "Meet here", "LOCATION", now, parentId));
        when(locations.findByMessageId(messageId)).thenReturn(Optional.empty());
        when(messages.eventSequence(messageId)).thenReturn(7L);

        GroupChatLocationRequest req = new GroupChatLocationRequest(46.77, 23.59, "Central Park", "Cluj");
        GroupChatMessageResponse response = service.sendLocation(groupId, userId, messageId, "  Meet here  ", req, parentId);

        assertThat(response.messageType()).isEqualTo("LOCATION");
        assertThat(response.location()).isEqualTo(new GroupChatLocationResponse(46.77, 23.59, "Central Park", "Cluj"));
        assertThat(response.replyTo().messageId()).isEqualTo(parentId);
        verify(locations).insert(new GroupChatLocation(messageId, 46.77, 23.59, "Central Park", "Cluj"));
        verify(messages).setPayload(eq(messageId), any());
    }

    @Test
    void sendLocationValidatesMembershipCoordinatesCaptionAndReplyTarget() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        GroupChatLocationRequest valid = new GroupChatLocationRequest(46.77, 23.59, "Park", "Cluj");

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(false);
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, messageId, "Hi", valid, null))
                .isInstanceOf(TripGroupNotFoundException.class);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, null, "Hi", valid, null))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, messageId, "Hi",
                new GroupChatLocationRequest(95.0, 23.59, "Park", null), null))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, messageId, "Hi",
                new GroupChatLocationRequest(46.77, 190.0, "Park", null), null))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, messageId, "Bad\u0007text", valid, null))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        UUID missingParent = UUID.randomUUID();
        when(messages.findById(messageId)).thenReturn(Optional.empty());
        when(messages.findById(missingParent)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.sendLocation(groupId, userId, messageId, "Hi", valid, missingParent))
                .isInstanceOf(GroupChatInvalidMessageException.class);
    }

    @Test
    void sendLocationHandlesIdempotentRetryAndRejectsConflicts() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-08T10:00:00Z");
        GroupChatLocationResponse locDto = new GroupChatLocationResponse(46.77, 23.59, "Park", "Cluj");
        GroupChatMessage existing = new GroupChatMessage(
                messageId, groupId, 2L, userId, "Ana", "Meet", "LOCATION", now, null, null, locDto, false);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(messages.findById(messageId)).thenReturn(Optional.of(existing));
        when(locations.findByMessageId(messageId))
                .thenReturn(Optional.of(new GroupChatLocation(messageId, 46.77, 23.59, "Park", "Cluj")));

        GroupChatMessageResponse retry = service.sendLocation(
                groupId, userId, messageId, "Meet", new GroupChatLocationRequest(46.77, 23.59, "Park", "Cluj"), null);
        assertThat(retry.id()).isEqualTo(messageId);

        assertThatThrownBy(() -> service.sendLocation(
                groupId, userId, messageId, "Meet", new GroupChatLocationRequest(47.00, 23.59, "Park", "Cluj"), null))
                .isInstanceOf(GroupChatConflictException.class);
        assertThatThrownBy(() -> service.sendLocation(
                groupId, userId, messageId, "Other", new GroupChatLocationRequest(46.77, 23.59, "Park", "Cluj"), null))
                .isInstanceOf(GroupChatConflictException.class);
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void locationControllerMapsInvalidCoordinatesToBadRequestProblemDetail() throws Exception {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);

        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "HS256")
                .subject(userId.toString())
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GroupChatLocationController(service))
                .setControllerAdvice(new GroupChatExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();

        mvc.perform(post("/api/trip-plan-groups/" + groupId + "/chat/messages/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "messageId": "%s",
                                  "body": "Bad coords",
                                  "location": { "latitude": 120.0, "longitude": 23.59, "title": "Bad" }
                                }
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Invalid coordinates"));
    }
}
