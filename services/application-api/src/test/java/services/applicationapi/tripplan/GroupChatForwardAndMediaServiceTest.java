package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import services.applicationapi.login.configurations.LoginProperties;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.dto.ForwardGroupChatMessageRequest;
import services.applicationapi.tripplan.dto.GroupChatLocationResponse;
import services.applicationapi.tripplan.dto.GroupChatMediaPage;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.model.GroupChatDocument;
import services.applicationapi.tripplan.model.GroupChatDocumentMetadata;
import services.applicationapi.tripplan.model.GroupChatImage;
import services.applicationapi.tripplan.model.GroupChatLocation;
import services.applicationapi.tripplan.model.GroupChatMessage;
import services.applicationapi.tripplan.model.GroupChatVideo;
import services.applicationapi.tripplan.repository.GroupChatDocumentRepository;
import services.applicationapi.tripplan.repository.GroupChatImageRepository;
import services.applicationapi.tripplan.repository.GroupChatLocationRepository;
import services.applicationapi.tripplan.repository.GroupChatPollRepository;
import services.applicationapi.tripplan.repository.GroupChatRepository;
import services.applicationapi.tripplan.repository.GroupChatVideoRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.service.exceptions.GroupChatConflictException;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageNormalizer;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageStorage;
import services.applicationapi.tripplan.service.groupchat.GroupChatServiceImpl;
import services.applicationapi.tripplan.service.groupchat.GroupChatVideoNormalizer;
import services.applicationapi.tripplan.service.groupchat.GroupChatVideoStorage;
import tools.jackson.databind.ObjectMapper;

class GroupChatForwardAndMediaServiceTest {

    private GroupChatRepository messages;
    private GroupChatImageRepository images;
    private GroupChatVideoRepository videos;
    private GroupChatDocumentRepository documents;
    private GroupChatLocationRepository locations;
    private GroupChatImageStorage imageStorage;
    private GroupChatVideoStorage videoStorage;
    private TripPlanGroupMemberRepository members;
    private GroupChatServiceImpl service;

    @BeforeEach
    void setup() {
        messages = mock(GroupChatRepository.class);
        GroupChatPollRepository polls = mock(GroupChatPollRepository.class);
        images = mock(GroupChatImageRepository.class);
        videos = mock(GroupChatVideoRepository.class);
        documents = mock(GroupChatDocumentRepository.class);
        locations = mock(GroupChatLocationRepository.class);
        imageStorage = mock(GroupChatImageStorage.class);
        videoStorage = mock(GroupChatVideoStorage.class);
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        members = mock(TripPlanGroupMemberRepository.class);
        GroupChatProperties properties = new GroupChatProperties(
                "trip-group-chat-topic", 6, 50, 2000, 10, 100,
                5_242_880L, 16_000_000L, 1600, 20_971_520L, 180,
                Duration.ofMinutes(5), 1000L, 50, Duration.ofSeconds(5), Duration.ofMinutes(1));
        LoginProperties loginProperties = new LoginProperties(
                "walkaround", "walkaround-api", "0123456789abcdef0123456789abcdef0123456789abcdef",
                Duration.ofMinutes(10), Duration.ofDays(7), List.of(), false, "None");
        service = new GroupChatServiceImpl(
                messages, polls, images, videos, documents, locations,
                imageStorage, videoStorage,
                mock(GroupChatImageNormalizer.class), mock(GroupChatVideoNormalizer.class),
                txManager, members, properties, loginProperties, mock(JwtEncoder.class), new ObjectMapper());
    }

    @Test
    void forwardCopiesSupportedMessageTypesAndSetsOutboxPayload() {
        UUID userId = UUID.randomUUID();
        UUID sourceGroup = UUID.randomUUID();
        UUID targetGroup = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-08T10:00:00Z");

        when(members.existsByGroup_IdAndUser_Id(targetGroup, userId)).thenReturn(true);
        when(members.existsByGroup_IdAndUser_Id(sourceGroup, userId)).thenReturn(true);

        // IMAGE forward
        UUID srcImgMsgId = UUID.randomUUID();
        UUID newImgMsgId = UUID.randomUUID();
        GroupChatMessage srcImgMsg = new GroupChatMessage(
                srcImgMsgId, sourceGroup, 1L, UUID.randomUUID(), "Bob", "Photo", "IMAGE", now, null);
        GroupChatMessage savedImgMsg = new GroupChatMessage(
                newImgMsgId, targetGroup, 5L, userId, "Ana", "Photo", "IMAGE", now, null, null, null, true);

        when(messages.findById(srcImgMsgId)).thenReturn(Optional.of(srcImgMsg));
        when(images.findByMessageId(srcImgMsgId))
                .thenReturn(Optional.of(new GroupChatImage(srcImgMsgId, "f1", "/img.jpg", "sha1", 800, 600)));
        when(messages.findById(newImgMsgId)).thenReturn(Optional.empty(), Optional.of(savedImgMsg));
        when(messages.insert(eq(newImgMsgId), eq(targetGroup), eq(userId), eq("Photo"), eq("IMAGE"), any(), eq(null), eq(true)))
                .thenReturn(savedImgMsg);
        when(images.findByMessageId(newImgMsgId))
                .thenReturn(Optional.empty(), Optional.of(new GroupChatImage(newImgMsgId, "f1", "/img.jpg", "sha1", 800, 600)));
        when(imageStorage.signedUrl("/img.jpg")).thenReturn("https://cdn.test/img.jpg");
        when(messages.eventSequence(newImgMsgId)).thenReturn(11L);

        GroupChatMessageResponse imgResponse = service.forward(
                targetGroup, userId, new ForwardGroupChatMessageRequest(newImgMsgId, sourceGroup, srcImgMsgId));
        assertThat(imgResponse.forwarded()).isTrue();
        assertThat(imgResponse.image().url()).isEqualTo("https://cdn.test/img.jpg");
        verify(images).insert(new GroupChatImage(newImgMsgId, "f1", "/img.jpg", "sha1", 800, 600));
        verify(messages).setPayload(eq(newImgMsgId), any());

        // LOCATION forward
        UUID srcLocMsgId = UUID.randomUUID();
        UUID newLocMsgId = UUID.randomUUID();
        GroupChatLocationResponse locDto = new GroupChatLocationResponse(46.77, 23.59, "Park", "Cluj");
        GroupChatMessage srcLocMsg = new GroupChatMessage(
                srcLocMsgId, sourceGroup, 2L, UUID.randomUUID(), "Bob", "Meet", "LOCATION", now, null, null, locDto, false);
        GroupChatMessage savedLocMsg = new GroupChatMessage(
                newLocMsgId, targetGroup, 6L, userId, "Ana", "Meet", "LOCATION", now, null, null, locDto, true);

        when(messages.findById(srcLocMsgId)).thenReturn(Optional.of(srcLocMsg));
        when(locations.findByMessageId(srcLocMsgId))
                .thenReturn(Optional.of(new GroupChatLocation(srcLocMsgId, 46.77, 23.59, "Park", "Cluj")));
        when(messages.findById(newLocMsgId)).thenReturn(Optional.empty(), Optional.of(savedLocMsg));
        when(messages.insert(eq(newLocMsgId), eq(targetGroup), eq(userId), eq("Meet"), eq("LOCATION"), any(), eq(null), eq(true)))
                .thenReturn(savedLocMsg);
        when(locations.findByMessageId(newLocMsgId)).thenReturn(Optional.empty());
        when(messages.eventSequence(newLocMsgId)).thenReturn(12L);

        GroupChatMessageResponse locResponse = service.forward(
                targetGroup, userId, new ForwardGroupChatMessageRequest(newLocMsgId, sourceGroup, srcLocMsgId));
        assertThat(locResponse.forwarded()).isTrue();
        assertThat(locResponse.location()).isEqualTo(locDto);
        verify(locations).insert(new GroupChatLocation(newLocMsgId, 46.77, 23.59, "Park", "Cluj"));

        // VIDEO & DOCUMENT forward
        UUID srcVidMsgId = UUID.randomUUID();
        UUID newVidMsgId = UUID.randomUUID();
        GroupChatMessage srcVidMsg = new GroupChatMessage(
                srcVidMsgId, sourceGroup, 3L, UUID.randomUUID(), "Bob", "Clip", "VIDEO", now, null);
        GroupChatMessage savedVidMsg = new GroupChatMessage(
                newVidMsgId, targetGroup, 7L, userId, "Ana", "Clip", "VIDEO", now, null, null, null, true);
        when(messages.findById(srcVidMsgId)).thenReturn(Optional.of(srcVidMsg));
        when(videos.findByMessageId(srcVidMsgId))
                .thenReturn(Optional.of(new GroupChatVideo(srcVidMsgId, "vf1", "/vid.mp4", "vsha", 15)));
        when(messages.findById(newVidMsgId)).thenReturn(Optional.empty(), Optional.of(savedVidMsg));
        when(messages.insert(eq(newVidMsgId), eq(targetGroup), eq(userId), eq("Clip"), eq("VIDEO"), any(), eq(null), eq(true)))
                .thenReturn(savedVidMsg);
        when(videos.findByMessageId(newVidMsgId))
                .thenReturn(Optional.empty(), Optional.of(new GroupChatVideo(newVidMsgId, "vf1", "/vid.mp4", "vsha", 15)));
        when(videoStorage.signedUrl("/vid.mp4")).thenReturn("https://cdn.test/vid.mp4");
        when(messages.eventSequence(newVidMsgId)).thenReturn(13L);

        assertThat(service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(newVidMsgId, sourceGroup, srcVidMsgId)).video().url())
                .isEqualTo("https://cdn.test/vid.mp4");

        UUID srcDocMsgId = UUID.randomUUID();
        UUID newDocMsgId = UUID.randomUUID();
        GroupChatDocumentMetadata docMeta = new GroupChatDocumentMetadata("plan.pdf", "application/pdf", 1234L);
        GroupChatMessage srcDocMsg = new GroupChatMessage(
                srcDocMsgId, sourceGroup, 4L, UUID.randomUUID(), "Bob", "Plan", "DOCUMENT", now, null, docMeta);
        GroupChatMessage savedDocMsg = new GroupChatMessage(
                newDocMsgId, targetGroup, 8L, userId, "Ana", "Plan", "DOCUMENT", now, null, docMeta, null, true);
        when(messages.findById(srcDocMsgId)).thenReturn(Optional.of(srcDocMsg));
        when(documents.findByMessageId(srcDocMsgId))
                .thenReturn(Optional.of(new GroupChatDocument(srcDocMsgId, "df1", "/doc.pdf", "dsha", docMeta)));
        when(messages.findById(newDocMsgId)).thenReturn(Optional.empty(), Optional.of(savedDocMsg));
        when(messages.insert(eq(newDocMsgId), eq(targetGroup), eq(userId), eq("Plan"), eq("DOCUMENT"), any(), eq(null), eq(true)))
                .thenReturn(savedDocMsg);
        when(documents.findByMessageId(newDocMsgId)).thenReturn(Optional.empty());
        when(messages.eventSequence(newDocMsgId)).thenReturn(14L);

        assertThat(service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(newDocMsgId, sourceGroup, srcDocMsgId)).document())
                .isEqualTo(docMeta);
    }

    @Test
    void forwardValidatesMembershipTypeAndIdempotencyConflicts() {
        UUID userId = UUID.randomUUID();
        UUID sourceGroup = UUID.randomUUID();
        UUID targetGroup = UUID.randomUUID();
        UUID pollId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-08T10:00:00Z");

        when(members.existsByGroup_IdAndUser_Id(targetGroup, userId)).thenReturn(false);
        assertThatThrownBy(() -> service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(UUID.randomUUID(), sourceGroup, pollId)))
                .isInstanceOf(TripGroupNotFoundException.class);

        when(members.existsByGroup_IdAndUser_Id(targetGroup, userId)).thenReturn(true);
        when(members.existsByGroup_IdAndUser_Id(sourceGroup, userId)).thenReturn(false);
        assertThatThrownBy(() -> service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(UUID.randomUUID(), sourceGroup, pollId)))
                .isInstanceOf(TripGroupNotFoundException.class);

        when(members.existsByGroup_IdAndUser_Id(sourceGroup, userId)).thenReturn(true);
        when(messages.findById(pollId)).thenReturn(Optional.of(
                new GroupChatMessage(pollId, sourceGroup, 1L, userId, "Ana", "Vote?", "POLL", now, null)));
        assertThatThrownBy(() -> service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(UUID.randomUUID(), sourceGroup, pollId)))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        UUID textId = UUID.randomUUID();
        UUID dupId = UUID.randomUUID();
        GroupChatMessage srcText = new GroupChatMessage(
                textId, sourceGroup, 2L, userId, "Ana", "Hello", "TEXT", now, null);
        when(messages.findById(textId)).thenReturn(Optional.of(srcText));
        when(messages.findById(dupId)).thenReturn(Optional.of(
                new GroupChatMessage(dupId, targetGroup, 3L, userId, "Ana", "Different", "TEXT", now, null, null, null, true)));
        assertThatThrownBy(() -> service.forward(targetGroup, userId,
                new ForwardGroupChatMessageRequest(dupId, sourceGroup, textId)))
                .isInstanceOf(GroupChatConflictException.class);
    }

    @Test
    void mediaListsPagedItemsAndValidatesTypeAndCursors() {
        UUID userId = UUID.randomUUID();
        UUID groupId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-08T10:00:00Z");

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(false);
        assertThatThrownBy(() -> service.media(groupId, userId, "IMAGE", null, 10))
                .isInstanceOf(TripGroupNotFoundException.class);

        when(members.existsByGroup_IdAndUser_Id(groupId, userId)).thenReturn(true);
        assertThatThrownBy(() -> service.media(groupId, userId, "TEXT", null, 10))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> service.media(groupId, userId, "IMAGE", 0L, 10))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> service.media(groupId, userId, "IMAGE", null, 51))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        UUID m1 = UUID.randomUUID();
        UUID m2 = UUID.randomUUID();
        UUID m3 = UUID.randomUUID();
        when(messages.media(groupId, "IMAGE", null, 3)).thenReturn(List.of(
                new GroupChatMessage(m3, groupId, 30L, userId, "Ana", "", "IMAGE", now, null),
                new GroupChatMessage(m2, groupId, 20L, userId, "Ana", "", "IMAGE", now, null),
                new GroupChatMessage(m1, groupId, 10L, userId, "Ana", "", "IMAGE", now, null)));
        when(images.findByMessageId(any())).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return Optional.of(new GroupChatImage(id, "f", "/p.jpg", "sha", 100, 100));
        });
        when(imageStorage.signedUrl("/p.jpg")).thenReturn("https://cdn.test/p.jpg");

        GroupChatMediaPage page = service.media(groupId, userId, "IMAGE", null, 2);
        assertThat(page.items()).hasSize(2);
        assertThat(page.nextBeforeSequence()).isEqualTo(20L);

        when(messages.media(groupId, "IMAGE", 20L, 3)).thenReturn(List.of(
                new GroupChatMessage(m1, groupId, 10L, userId, "Ana", "", "IMAGE", now, null)));
        GroupChatMediaPage lastPage = service.media(groupId, userId, "IMAGE", 20L, 2);
        assertThat(lastPage.items()).hasSize(1);
        assertThat(lastPage.nextBeforeSequence()).isNull();
    }
}
