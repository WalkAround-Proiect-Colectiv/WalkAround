package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import services.applicationapi.tripplan.controllers.GroupChatVoiceController;
import services.applicationapi.tripplan.controllers.exceptionhandlers.GroupChatExceptionHandler;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.model.GroupChatMessage;
import services.applicationapi.tripplan.model.GroupChatVoice;
import services.applicationapi.tripplan.model.GroupChatVoiceMetadata;
import services.applicationapi.tripplan.repository.GroupChatRepository;
import services.applicationapi.tripplan.repository.GroupChatVoiceRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.service.exceptions.GroupChatConflictException;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;
import services.applicationapi.tripplan.service.exceptions.GroupChatVoiceNotFoundException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.groupchat.GroupChatVoiceServiceImpl;
import services.applicationapi.tripplan.service.groupchat.GroupChatVoiceStorage;
import services.applicationapi.tripplan.service.groupchat.GroupChatVoiceValidator;
import tools.jackson.databind.ObjectMapper;

class GroupChatVoiceServiceTest {

    private GroupChatRepository messages;
    private GroupChatVoiceRepository voices;
    private TripPlanGroupMemberRepository members;
    private GroupChatVoiceStorage storage;
    private GroupChatVoiceValidator validator;
    private GroupChatVoiceServiceImpl service;

    @BeforeEach
    void setup() {
        messages = mock(GroupChatRepository.class);
        voices = mock(GroupChatVoiceRepository.class);
        members = mock(TripPlanGroupMemberRepository.class);
        storage = mock(GroupChatVoiceStorage.class);
        validator = mock(GroupChatVoiceValidator.class);
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        service = new GroupChatVoiceServiceImpl(
                messages, voices, members, storage, validator, txManager, new ObjectMapper());
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void nonMemberCannotSendAndValidatorOrStorageAreNeverCalled() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(false);

        assertThatThrownBy(() -> service.send(groupId, userId, messageId, sampleFile(), 15, null))
                .isInstanceOf(TripGroupNotFoundException.class);
        verifyNoInteractions(validator, storage, voices);
    }

    @Test
    void sendUploadsPersistsVoiceRowAndSerializesOutboxPayload() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 15, 1280);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1, 2, 3}, "m4a", "sha-1", metadata);
        GroupChatVoiceStorage.StoredVoice stored =
                new GroupChatVoiceStorage.StoredVoice("file-1", "/walkaround/group-chat-voice/" + groupId + "/v.m4a");

        GroupChatMessage parent = new GroupChatMessage(
                parentId, groupId, 1L, userId, "Ana", "Where?", "TEXT", now, null);
        GroupChatMessage savedBase = new GroupChatMessage(
                messageId, groupId, 2L, userId, "Ana", "", "VOICE", now, parentId);
        GroupChatMessage savedWithVoice = new GroupChatMessage(
                messageId, groupId, 2L, userId, "Ana", "", "VOICE", now, parentId, null, null, false, metadata);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(15))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.empty(), Optional.of(savedWithVoice));
        when(messages.findById(parentId)).thenReturn(Optional.of(parent));
        when(storage.upload(groupId, messageId, validated.bytes(), "m4a", "audio/mp4")).thenReturn(stored);
        when(messages.insert(eq(messageId), eq(groupId), eq(userId), eq(""), eq("VOICE"), any(), eq(parentId)))
                .thenReturn(savedBase);
        when(voices.findByMessageId(messageId)).thenReturn(Optional.empty());
        when(messages.eventSequence(messageId)).thenReturn(9L);

        GroupChatMessageResponse response = service.send(groupId, userId, messageId, sampleFile(), 15, parentId);

        assertThat(response.messageType()).isEqualTo("VOICE");
        assertThat(response.body()).isEmpty();
        assertThat(response.voice()).isEqualTo(metadata);
        assertThat(response.replyTo()).isNotNull();
        assertThat(response.replyTo().preview()).isEqualTo("Where?");

        verify(voices).insert(new GroupChatVoice(messageId, stored.fileId(), stored.filePath(), "sha-1", metadata));
        ArgumentCaptor<String> payloadCaptor = ArgumentCaptor.forClass(String.class);
        verify(messages).setPayload(eq(messageId), payloadCaptor.capture());
        assertThat(payloadCaptor.getValue())
                .contains("\"messageType\":\"VOICE\"")
                .contains("\"durationSeconds\":15")
                .contains("\"replyTo\":");
    }

    @Test
    void idempotentRetryReturnsExistingMessageWithoutUploading() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 20, 2048);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1, 2}, "m4a", "sha-same", metadata);
        GroupChatMessage existing = new GroupChatMessage(
                messageId, groupId, 3L, userId, "Ana", "", "VOICE", now, null, null, null, false, metadata);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(20))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.of(existing));
        when(voices.findByMessageId(messageId)).thenReturn(Optional.of(
                new GroupChatVoice(messageId, "f1", "/walkaround/group-chat-voice/" + groupId + "/a.m4a", "sha-same", metadata)));

        GroupChatMessageResponse response = service.send(groupId, userId, messageId, sampleFile(), 20, null);

        assertThat(response.id()).isEqualTo(messageId);
        assertThat(response.voice()).isEqualTo(metadata);
        verifyNoInteractions(storage);
    }

    @Test
    void conflictingRetryThrowsConflictWithoutUploading() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 20, 2048);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1, 2}, "m4a", "sha-new", metadata);
        GroupChatMessage existing = new GroupChatMessage(
                messageId, groupId, 3L, userId, "Ana", "", "VOICE", now, null, null, null, false, metadata);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(20))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.of(existing));
        when(voices.findByMessageId(messageId)).thenReturn(Optional.of(
                new GroupChatVoice(messageId, "f1", "/walkaround/group-chat-voice/" + groupId + "/a.m4a", "sha-old", metadata)));

        assertThatThrownBy(() -> service.send(groupId, userId, messageId, sampleFile(), 20, null))
                .isInstanceOf(GroupChatConflictException.class);
        verifyNoInteractions(storage);
    }

    @Test
    void invalidReplyTargetThrowsBeforeUpload() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        UUID missingParentId = UUID.randomUUID();
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 10, 500);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1}, "m4a", "sha-1", metadata);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(10))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.empty());
        when(messages.findById(missingParentId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.send(groupId, userId, messageId, sampleFile(), 10, missingParentId))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        verifyNoInteractions(storage);
    }

    @Test
    void transactionFailureDeletesUploadedFile() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 10, 500);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1}, "m4a", "sha-1", metadata);
        GroupChatVoiceStorage.StoredVoice stored =
                new GroupChatVoiceStorage.StoredVoice("file-del", "/walkaround/group-chat-voice/" + groupId + "/v.m4a");
        GroupChatMessage savedBase = new GroupChatMessage(
                messageId, groupId, 1L, userId, "Ana", "", "VOICE", now, null);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(10))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.empty());
        when(storage.upload(groupId, messageId, validated.bytes(), "m4a", "audio/mp4")).thenReturn(stored);
        when(messages.insert(eq(messageId), eq(groupId), eq(userId), eq(""), eq("VOICE"), any(), eq(null)))
                .thenReturn(savedBase);
        when(voices.findByMessageId(messageId)).thenReturn(Optional.empty());
        doThrow(new RuntimeException("db error")).when(voices).insert(any());

        assertThatThrownBy(() -> service.send(groupId, userId, messageId, sampleFile(), 10, null))
                .isInstanceOf(RuntimeException.class);
        verify(storage).delete(stored);
    }

    @Test
    void playbackLinkChecksMembershipAndVoiceTypeAndReturnsSignedUrl() {
        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 10, 500);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(false);
        assertThatThrownBy(() -> service.playbackLink(groupId, userId, messageId))
                .isInstanceOf(TripGroupNotFoundException.class);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(messages.findById(messageId)).thenReturn(Optional.of(
                new GroupChatMessage(messageId, groupId, 1L, userId, "Ana", "hi", "TEXT", now, null)));
        assertThatThrownBy(() -> service.playbackLink(groupId, userId, messageId))
                .isInstanceOf(GroupChatVoiceNotFoundException.class);

        String path = "/walkaround/group-chat-voice/" + groupId + "/v.m4a";
        when(messages.findById(messageId)).thenReturn(Optional.of(
                new GroupChatMessage(messageId, groupId, 1L, userId, "Ana", "", "VOICE", now, null, null, null, false, metadata)));
        when(voices.findByMessageId(messageId)).thenReturn(Optional.of(
                new GroupChatVoice(messageId, "f1", path, "sha-1", metadata)));
        when(storage.signedUrl(path)).thenReturn("https://ik.example.test" + path + "?ik-t=1&ik-s=sig");

        var link = service.playbackLink(groupId, userId, messageId);
        assertThat(link.url()).isEqualTo("https://ik.example.test" + path + "?ik-t=1&ik-s=sig");
    }

    @Test
    void controllerUploadAndPlaybackReturnExpectedResponsesAndEnforceMembership() throws Exception {
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GroupChatVoiceController(service))
                .setControllerAdvice(new GroupChatExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();

        UUID groupId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-11T12:00:00Z");
        Jwt jwt = Jwt.withTokenValue("tok").header("alg", "none").subject(userId.toString()).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        GroupChatVoiceMetadata metadata = new GroupChatVoiceMetadata("audio/mp4", 18, 1024);
        GroupChatVoiceValidator.ValidatedVoice validated =
                new GroupChatVoiceValidator.ValidatedVoice(new byte[]{1}, "m4a", "sha-1", metadata);
        String path = "/walkaround/group-chat-voice/" + groupId + "/v.m4a";
        GroupChatVoiceStorage.StoredVoice stored = new GroupChatVoiceStorage.StoredVoice("f1", path);
        GroupChatMessage savedBase = new GroupChatMessage(messageId, groupId, 1L, userId, "Ana", "", "VOICE", now, null);
        GroupChatMessage savedWithVoice = new GroupChatMessage(
                messageId, groupId, 1L, userId, "Ana", "", "VOICE", now, null, null, null, false, metadata);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        when(validator.validate(any(), eq(18))).thenReturn(validated);
        when(messages.findById(messageId)).thenReturn(Optional.empty(), Optional.of(savedWithVoice));
        when(storage.upload(groupId, messageId, validated.bytes(), "m4a", "audio/mp4")).thenReturn(stored);
        when(messages.insert(eq(messageId), eq(groupId), eq(userId), eq(""), eq("VOICE"), any(), eq(null)))
                .thenReturn(savedBase);
        when(voices.findByMessageId(messageId)).thenReturn(
                Optional.empty(), Optional.of(new GroupChatVoice(messageId, "f1", path, "sha-1", metadata)));
        when(messages.eventSequence(messageId)).thenReturn(1L);
        when(storage.signedUrl(path)).thenReturn("https://ik.example.test" + path + "?ik-t=1&ik-s=sig");

        mvc.perform(multipart("/api/trip-plan-groups/{groupId}/chat/messages/voice", groupId)
                        .file(sampleFile())
                        .param("messageId", messageId.toString())
                        .param("durationSeconds", "18"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.messageType").value("VOICE"))
                .andExpect(jsonPath("$.voice.durationSeconds").value(18));

        mvc.perform(get("/api/trip-plan-groups/{groupId}/chat/messages/{messageId}/voice-url", groupId, messageId))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.url").value("https://ik.example.test" + path + "?ik-t=1&ik-s=sig"));

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(false);
        mvc.perform(get("/api/trip-plan-groups/{groupId}/chat/messages/{messageId}/voice-url", groupId, messageId))
                .andExpect(status().isNotFound());
    }

    private static MockMultipartFile sampleFile() {
        return new MockMultipartFile("audio", "voice.m4a", "audio/mp4",
                new byte[]{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '});
    }
}
