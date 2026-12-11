package services.applicationapi.tripplan.service.groupchat;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.dto.GroupChatReplyResponse;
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
import tools.jackson.databind.ObjectMapper;

/**
 * Coordinates membership checks, audio validation, ImageKit upload, and transactional persistence
 * for group chat voice messages.
 */
@Service
public class GroupChatVoiceServiceImpl implements GroupChatVoiceService {

    private static final Logger log = LoggerFactory.getLogger(GroupChatVoiceServiceImpl.class);

    private final GroupChatRepository messages;
    private final GroupChatVoiceRepository voices;
    private final TripPlanGroupMemberRepository members;
    private final GroupChatVoiceStorage storage;
    private final GroupChatVoiceValidator validator;
    private final TransactionTemplate transactions;
    private final ObjectMapper mapper;

    public GroupChatVoiceServiceImpl(
            GroupChatRepository messages,
            GroupChatVoiceRepository voices,
            TripPlanGroupMemberRepository members,
            GroupChatVoiceStorage storage,
            GroupChatVoiceValidator validator,
            PlatformTransactionManager transactionManager,
            ObjectMapper mapper
    ) {
        this.messages = messages;
        this.voices = voices;
        this.members = members;
        this.storage = storage;
        this.validator = validator;
        this.transactions = new TransactionTemplate(transactionManager);
        this.mapper = mapper;
    }

    /**
     * Validates and stores a voice message, returning the existing message on an idempotent retry.
     */
    @Override
    public GroupChatMessageResponse send(UUID groupId, UUID userId, UUID messageId,
                                         MultipartFile audio, Integer durationSeconds, UUID replyToMessageId) {
        // 1. Enforce group membership before touching the uploaded file or external storage.
        requireMember(groupId, userId);
        if (messageId == null) {
            throw new GroupChatInvalidMessageException("Message ID is required");
        }

        // 2. Validate audio format, duration, and size limits from bytes.
        var validated = validator.validate(audio, durationSeconds);

        // 3. Short-circuit idempotent retries before uploading a duplicate file.
        var existing = messages.findById(messageId);
        if (existing.isPresent()) {
            return sameVoice(existing.get(), groupId, userId, validated, replyToMessageId);
        }

        // 4. Verify any quoted reply target belongs to this group before external upload.
        requireReplyTarget(groupId, replyToMessageId);

        // 5. Upload private audio file to ImageKit before opening the database transaction.
        var uploaded = storage.upload(
                groupId, messageId, validated.bytes(), validated.extension(), validated.metadata().contentType());

        SendResult result;
        try {
            result = transactions.execute(status -> {
                // Re-check membership and reply target inside the transaction boundary.
                requireMember(groupId, userId);
                requireReplyTarget(groupId, replyToMessageId);

                var saved = messages.insert(messageId, groupId, userId, "", "VOICE", Instant.now(), replyToMessageId);
                if (voices.findByMessageId(saved.id()).isPresent()) {
                    return new SendResult(sameVoice(saved, groupId, userId, validated, replyToMessageId), false);
                }

                checkIdentity(saved, groupId, userId, replyToMessageId);
                voices.insert(new GroupChatVoice(
                        messageId, uploaded.fileId(), uploaded.filePath(), validated.sha256(), validated.metadata()));

                var response = response(messages.findById(messageId).orElseThrow());
                messages.setPayload(messageId, mapper.writeValueAsString(new VoiceEvent(
                        "GROUP_CHAT_MESSAGE",
                        response.id(),
                        response.conversationId(),
                        response.sequence(),
                        messages.eventSequence(messageId),
                        response.senderId(),
                        response.senderName(),
                        response.body(),
                        response.createdAt(),
                        "VOICE",
                        response.voice(),
                        response.replyTo()
                )));
                return new SendResult(response, true);
            });
            if (result == null) {
                throw new IllegalStateException("Voice message transaction failed");
            }
        } catch (RuntimeException exception) {
            storage.delete(uploaded);
            throw exception;
        }

        // Clean up the newly uploaded file if a concurrent retry already committed the message.
        if (!result.usedUpload()) {
            storage.delete(uploaded);
        }

        log.info("Saved group chat voice message {} in group {}", messageId, groupId);
        return result.response();
    }

    /**
     * Returns a short-lived signed playback URL for an existing voice message after verifying membership.
     */
    @Override
    @Transactional(readOnly = true)
    public PlaybackLink playbackLink(UUID groupId, UUID userId, UUID messageId) {
        requireMember(groupId, userId);
        messages.findById(messageId)
                .filter(m -> groupId.equals(m.conversationId()) && "VOICE".equals(m.messageType()))
                .orElseThrow(GroupChatVoiceNotFoundException::new);
        var voice = voices.findByMessageId(messageId).orElseThrow(GroupChatVoiceNotFoundException::new);
        return new PlaybackLink(storage.signedUrl(voice.filePath()));
    }

    private GroupChatMessageResponse sameVoice(GroupChatMessage message, UUID groupId, UUID userId,
                                               GroupChatVoiceValidator.ValidatedVoice validated, UUID replyTo) {
        checkIdentity(message, groupId, userId, replyTo);
        var voice = voices.findByMessageId(message.id()).orElseThrow(GroupChatConflictException::new);
        if (!voice.contentSha256().equals(validated.sha256()) || !voice.metadata().equals(validated.metadata())) {
            throw new GroupChatConflictException();
        }
        return response(message);
    }

    private void checkIdentity(GroupChatMessage message, UUID groupId, UUID userId, UUID replyTo) {
        if (!groupId.equals(message.conversationId())
                || !userId.equals(message.senderId())
                || !"VOICE".equals(message.messageType())
                || !"".equals(message.body())
                || !Objects.equals(replyTo, message.replyToMessageId())) {
            throw new GroupChatConflictException();
        }
    }

    private GroupChatMessageResponse response(GroupChatMessage message) {
        var reply = message.replyToMessageId() == null ? null : messages.findById(message.replyToMessageId())
                .filter(m -> m.conversationId().equals(message.conversationId()))
                .map(GroupChatReplyResponse::from)
                .orElse(null);
        return GroupChatMessageResponse.from(message, null, null, reply);
    }

    private void requireMember(UUID groupId, UUID userId) {
        if (!members.existsByGroup_IdAndUser_Id(groupId, userId)) {
            throw new TripGroupNotFoundException();
        }
    }

    private void requireReplyTarget(UUID groupId, UUID messageId) {
        if (messageId != null && messages.findById(messageId)
                .filter(m -> groupId.equals(m.conversationId())).isEmpty()) {
            throw new GroupChatInvalidMessageException("Reply target is not available in this group");
        }
    }

    private record SendResult(GroupChatMessageResponse response, boolean usedUpload) {
    }

    private record VoiceEvent(
            String type,
            UUID messageId,
            UUID conversationId,
            long sequence,
            long eventSequence,
            UUID senderId,
            String senderName,
            String body,
            Instant createdAt,
            String messageType,
            GroupChatVoiceMetadata voice,
            GroupChatReplyResponse replyTo
    ) {
    }
}
