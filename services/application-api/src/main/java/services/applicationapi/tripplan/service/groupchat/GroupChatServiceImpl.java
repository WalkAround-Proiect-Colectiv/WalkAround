package services.applicationapi.tripplan.service.groupchat;

import services.applicationapi.tripplan.dto.*;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.login.configurations.LoginProperties;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.model.*;
import services.applicationapi.tripplan.repository.*;
import services.applicationapi.tripplan.service.exceptions.*;
import tools.jackson.databind.ObjectMapper;

@Service
public class GroupChatServiceImpl implements GroupChatService {

    private static final Logger log = LoggerFactory.getLogger(GroupChatServiceImpl.class);

    private final GroupChatRepository messages;
    private final GroupChatPollRepository polls;
    private final GroupChatImageRepository images;
    private final GroupChatVideoRepository videos;
    private final GroupChatImageStorage imageStorage;
    private final GroupChatVideoStorage videoStorage;
    private final GroupChatImageNormalizer imageNormalizer;
    private final GroupChatVideoNormalizer videoNormalizer;
    private final TransactionTemplate transactions;
    private final TripPlanGroupMemberRepository members;
    private final GroupChatProperties properties;
    private final LoginProperties loginProperties;
    private final JwtEncoder jwtEncoder;
    private final ObjectMapper mapper;

    private final GroupChatDocumentRepository documents;
    private final GroupChatLocationRepository locations;

    public GroupChatServiceImpl(GroupChatRepository messages, GroupChatPollRepository polls,
                                GroupChatImageRepository images, GroupChatVideoRepository videos,
                                GroupChatImageStorage imageStorage, GroupChatVideoStorage videoStorage,
                                GroupChatImageNormalizer imageNormalizer,
                                GroupChatVideoNormalizer videoNormalizer,
                                PlatformTransactionManager transactionManager,
                                TripPlanGroupMemberRepository members,
                                GroupChatProperties properties, LoginProperties loginProperties,
                                @Qualifier("applicationJwtEncoder") JwtEncoder jwtEncoder,
                                ObjectMapper mapper) {
        this(messages, polls, images, videos, null, null, imageStorage, videoStorage,
                imageNormalizer, videoNormalizer, transactionManager, members,
                properties, loginProperties, jwtEncoder, mapper);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public GroupChatServiceImpl(GroupChatRepository messages, GroupChatPollRepository polls,
                                GroupChatImageRepository images, GroupChatVideoRepository videos,
                                GroupChatDocumentRepository documents, GroupChatLocationRepository locations,
                                GroupChatImageStorage imageStorage, GroupChatVideoStorage videoStorage,
                                GroupChatImageNormalizer imageNormalizer,
                                GroupChatVideoNormalizer videoNormalizer,
                                PlatformTransactionManager transactionManager,
                                TripPlanGroupMemberRepository members,
                                GroupChatProperties properties, LoginProperties loginProperties,
                                @Qualifier("applicationJwtEncoder") JwtEncoder jwtEncoder,
                                ObjectMapper mapper) {
        this.messages = messages;
        this.polls = polls;
        this.images = images;
        this.videos = videos;
        this.documents = documents;
        this.locations = locations;
        this.imageStorage = imageStorage;
        this.videoStorage = videoStorage;
        this.imageNormalizer = imageNormalizer;
        this.videoNormalizer = videoNormalizer;
        this.transactions = new TransactionTemplate(transactionManager);
        this.members = members;
        this.properties = properties;
        this.loginProperties = loginProperties;
        this.jwtEncoder = jwtEncoder;
        this.mapper = mapper;
    }

    @Override
    @Transactional
    public GroupChatMessageResponse forward(UUID targetGroupId, UUID userId, ForwardGroupChatMessageRequest request) {
        requireMember(targetGroupId, userId);
        if (request == null || request.messageId() == null
                || request.sourceGroupId() == null || request.sourceMessageId() == null) {
            throw new GroupChatInvalidMessageException("Forward request is incomplete");
        }
        requireMember(request.sourceGroupId(), userId);

        GroupChatMessage source = messages.findById(request.sourceMessageId())
                .filter(found -> request.sourceGroupId().equals(found.conversationId()))
                .orElseThrow(() -> new GroupChatInvalidMessageException("Source message is not available in the source group"));

        if ("POLL".equals(source.messageType())) {
            throw new GroupChatInvalidMessageException("Poll messages cannot be forwarded");
        }
        if (!List.of("TEXT", "IMAGE", "VIDEO", "DOCUMENT", "LOCATION").contains(source.messageType())) {
            throw new GroupChatInvalidMessageException("Message type cannot be forwarded");
        }

        GroupChatImage sourceImage = "IMAGE".equals(source.messageType())
                ? images.findByMessageId(source.id()).orElseThrow(GroupChatImageNotFoundException::new) : null;
        GroupChatVideo sourceVideo = "VIDEO".equals(source.messageType())
                ? videos.findByMessageId(source.id()).orElseThrow(GroupChatVideoNotFoundException::new) : null;
        GroupChatDocument sourceDocument = "DOCUMENT".equals(source.messageType())
                ? documents.findByMessageId(source.id()).orElseThrow(GroupChatDocumentNotFoundException::new) : null;
        GroupChatLocation sourceLocation = "LOCATION".equals(source.messageType())
                ? locations.findByMessageId(source.id())
                .orElseThrow(() -> new GroupChatInvalidMessageException("Source location is missing")) : null;

        var existing = messages.findById(request.messageId());
        if (existing.isPresent()) {
            return sameForwardedMessage(existing.get(), targetGroupId, userId, source,
                    sourceImage, sourceVideo, sourceDocument, sourceLocation);
        }

        try {
            GroupChatMessage saved = messages.insert(
                    request.messageId(), targetGroupId, userId,
                    source.body(), source.messageType(), Instant.now(), null, true
            );

            boolean alreadyHasChild = switch (source.messageType()) {
                case "IMAGE" -> images.findByMessageId(saved.id()).isPresent();
                case "VIDEO" -> videos.findByMessageId(saved.id()).isPresent();
                case "DOCUMENT" -> documents.findByMessageId(saved.id()).isPresent();
                case "LOCATION" -> locations.findByMessageId(saved.id()).isPresent();
                default -> !saved.createdAt().isBefore(Instant.now().minusSeconds(1))
                        && !userId.equals(saved.senderId());
            };
            if (alreadyHasChild) {
                return sameForwardedMessage(saved, targetGroupId, userId, source,
                        sourceImage, sourceVideo, sourceDocument, sourceLocation);
            }

            if (!targetGroupId.equals(saved.conversationId()) || !userId.equals(saved.senderId())
                    || !saved.forwarded() || saved.replyToMessageId() != null
                    || !source.messageType().equals(saved.messageType())
                    || !source.body().equals(saved.body())) {
                throw new GroupChatConflictException();
            }

            switch (source.messageType()) {
                case "IMAGE" -> images.insert(new GroupChatImage(
                        saved.id(), sourceImage.fileId(), sourceImage.filePath(),
                        sourceImage.contentSha256(), sourceImage.width(), sourceImage.height()));
                case "VIDEO" -> videos.insert(new GroupChatVideo(
                        saved.id(), sourceVideo.imagekitFileId(), sourceVideo.imagekitFilePath(),
                        sourceVideo.contentSha256(), sourceVideo.durationSeconds()));
                case "DOCUMENT" -> documents.insert(new GroupChatDocument(
                        saved.id(), sourceDocument.fileId(), sourceDocument.filePath(),
                        sourceDocument.contentSha256(), sourceDocument.metadata()));
                case "LOCATION" -> locations.insert(new GroupChatLocation(
                        saved.id(), sourceLocation.latitude(), sourceLocation.longitude(),
                        sourceLocation.title(), sourceLocation.description()));
                default -> { }
            }

            GroupChatMessage reloaded = messages.findById(saved.id()).orElseThrow();
            GroupChatMessageResponse response = response(reloaded, userId);
            messages.setPayload(saved.id(), payload(response, messages.eventSequence(saved.id())));
            log.info("Forwarded message {} from group {} to group {} as {}",
                    source.id(), request.sourceGroupId(), targetGroupId, saved.id());
            return response;
        } catch (DataIntegrityViolationException exception) {
            throw new GroupChatConflictException();
        }
    }

    private GroupChatMessageResponse sameForwardedMessage(
            GroupChatMessage existing, UUID targetGroupId, UUID userId, GroupChatMessage source,
            GroupChatImage sourceImage, GroupChatVideo sourceVideo,
            GroupChatDocument sourceDocument, GroupChatLocation sourceLocation) {
        if (!targetGroupId.equals(existing.conversationId()) || !userId.equals(existing.senderId())
                || !existing.forwarded() || existing.replyToMessageId() != null
                || !source.messageType().equals(existing.messageType())
                || !source.body().equals(existing.body())) {
            throw new GroupChatConflictException();
        }
        switch (source.messageType()) {
            case "IMAGE" -> {
                var img = images.findByMessageId(existing.id()).orElseThrow(GroupChatConflictException::new);
                if (!sourceImage.contentSha256().equals(img.contentSha256())) throw new GroupChatConflictException();
            }
            case "VIDEO" -> {
                var vid = videos.findByMessageId(existing.id()).orElseThrow(GroupChatConflictException::new);
                if (!sourceVideo.contentSha256().equals(vid.contentSha256())) throw new GroupChatConflictException();
            }
            case "DOCUMENT" -> {
                var doc = documents.findByMessageId(existing.id()).orElseThrow(GroupChatConflictException::new);
                if (!sourceDocument.contentSha256().equals(doc.contentSha256())
                        || !sourceDocument.metadata().equals(doc.metadata())) {
                    throw new GroupChatConflictException();
                }
            }
            case "LOCATION" -> {
                var loc = locations.findByMessageId(existing.id()).orElseThrow(GroupChatConflictException::new);
                if (Math.abs(loc.latitude() - sourceLocation.latitude()) > 0.0001
                        || Math.abs(loc.longitude() - sourceLocation.longitude()) > 0.0001
                        || !Objects.equals(loc.title(), sourceLocation.title())
                        || !Objects.equals(loc.description(), sourceLocation.description())) {
                    throw new GroupChatConflictException();
                }
            }
            default -> { }
        }
        return response(existing, userId);
    }

    @Override
    public GroupChatMessageResponse sendImage(UUID groupId, UUID userId, UUID messageId,
                                              String caption, MultipartFile image, UUID replyToMessageId) {
        requireMember(groupId, userId);
        if (messageId == null) throw new GroupChatInvalidMessageException("Message ID is required");
        String body = caption == null ? "" : caption.strip();
        if (body.length() > properties.maxMessageLength()
                || body.codePoints().anyMatch(value -> Character.isISOControl(value)
                        && value != '\n' && value != '\r' && value != '\t')) {
            throw new GroupChatInvalidMessageException("Image caption is invalid");
        }
        var normalized = imageNormalizer.normalize(image);
        var existing = messages.findById(messageId);
        if (existing.isPresent()) {
            return sameImage(existing.get(), groupId, userId, body, normalized.sha256(), replyToMessageId);
        }

        requireReplyTarget(groupId, replyToMessageId);
        var uploaded = imageStorage.upload(groupId, messageId, normalized.jpeg());
        try {
            ImageSendResult result = transactions.execute(status -> {
                requireMember(groupId, userId);
                requireReplyTarget(groupId, replyToMessageId);
                GroupChatMessage saved = messages.insert(messageId, groupId, userId,
                    body, "IMAGE", Instant.now(), replyToMessageId);
                var previousImage = images.findByMessageId(saved.id());
                if (previousImage.isPresent()) {
                    return new ImageSendResult(sameImage(saved, groupId, userId,
                            body, normalized.sha256(), replyToMessageId), false);
                }
                if (!saved.conversationId().equals(groupId) || !userId.equals(saved.senderId())
                        || !"IMAGE".equals(saved.messageType()) || !body.equals(saved.body())
                        || !Objects.equals(saved.replyToMessageId(), replyToMessageId)) {
                    throw new GroupChatConflictException();
                }

                images.insert(new GroupChatImage(saved.id(), uploaded.fileId(), uploaded.filePath(),
                        normalized.sha256(), normalized.width(), normalized.height()));
                GroupChatMessageResponse response = response(saved, userId);
                messages.setPayload(saved.id(), payload(response, messages.eventSequence(saved.id())));
                return new ImageSendResult(response, true);
            });
            if (result == null) throw new IllegalStateException("Image message transaction failed");
            if (!result.usedUpload()) imageStorage.delete(uploaded.fileId());
            log.info("Saved group chat image message {} in conversation {}", messageId, groupId);
            return result.response();
        } catch (RuntimeException exception) {
            imageStorage.delete(uploaded.fileId());
            log.warn("Could not save group chat image message {}: {}", messageId,
                    exception.getClass().getSimpleName());
            throw exception;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public GroupChatImageResponse imageUrl(UUID groupId, UUID userId, UUID messageId) {
        requireMember(groupId, userId);
        GroupChatMessage message = messages.findById(messageId)
                .filter(found -> groupId.equals(found.conversationId())
                        && "IMAGE".equals(found.messageType()))
                .orElseThrow(GroupChatImageNotFoundException::new);
        return imageResponse(images.findByMessageId(message.id())
                .orElseThrow(GroupChatImageNotFoundException::new));
    }

    @Override
    public GroupChatMessageResponse sendVideo(UUID groupId, UUID userId, UUID messageId,
                                              String caption, MultipartFile video, UUID replyToMessageId) {
        requireMember(groupId, userId);
        if (messageId == null) throw new GroupChatInvalidMessageException("Message ID is required");
        String body = caption == null ? "" : caption.strip();
        if (body.length() > properties.maxMessageLength()
                || body.codePoints().anyMatch(value -> Character.isISOControl(value)
                && value != '\n' && value != '\r' && value != '\t')) {
            throw new GroupChatInvalidMessageException("Video caption is invalid");
        }

        var normalized = videoNormalizer.normalize(video);
        var existing = messages.findById(messageId);
        if (existing.isPresent()) {
            return sameVideo(existing.get(), groupId, userId, body, normalized.sha256(), replyToMessageId);
        }

        requireReplyTarget(groupId, replyToMessageId);

        var uploaded = videoStorage.upload(groupId, messageId, normalized.bytes());
        try {
            VideoSendResult result = transactions.execute(status -> {
                requireMember(groupId, userId);
                requireReplyTarget(groupId, replyToMessageId);

                GroupChatMessage saved = messages.insert(messageId, groupId, userId,
                        body, "VIDEO", Instant.now(), replyToMessageId);

                var previousVideo = videos.findByMessageId(saved.id());
                if (previousVideo.isPresent()) {
                    return new VideoSendResult(sameVideo(saved, groupId, userId,
                            body, normalized.sha256(), replyToMessageId), false);
                }

                if (!saved.conversationId().equals(groupId) || !userId.equals(saved.senderId())
                        || !"VIDEO".equals(saved.messageType()) || !body.equals(saved.body())
                        || !Objects.equals(saved.replyToMessageId(), replyToMessageId)) {
                    throw new GroupChatConflictException();
                }

                videos.insert(new GroupChatVideo(saved.id(), uploaded.fileId(), uploaded.filePath(),
                        normalized.sha256(), normalized.durationSeconds()));

                GroupChatMessageResponse response = response(saved, userId);
                messages.setPayload(saved.id(), payload(response, messages.eventSequence(saved.id())));
                return new VideoSendResult(response, true);
            });

            if (result == null) throw new IllegalStateException("Video message transaction failed");
            if (!result.usedUpload()) videoStorage.delete(uploaded.fileId());
            log.info("Saved group chat video message {} in conversation {}", messageId, groupId);
            return result.response();
        } catch (RuntimeException exception) {
            videoStorage.delete(uploaded.fileId());
            log.warn("Could not save group chat video message {}: {}", messageId,
                    exception.getClass().getSimpleName());
            throw exception;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public GroupChatVideoResponse videoUrl(UUID groupId, UUID userId, UUID messageId)
    {
        requireMember(groupId, userId);
        GroupChatMessage message = messages.findById(messageId)
                .filter(found -> groupId.equals(found.conversationId())
                        && "VIDEO".equals(found.messageType()))
                .orElseThrow(GroupChatVideoNotFoundException::new);
        return videoResponse(videos.findByMessageId(message.id())
                .orElseThrow(GroupChatVideoNotFoundException::new));
    }

    @Override
    @Transactional
    public GroupChatMessageResponse send(UUID groupId, UUID userId, GroupChatMessageRequest request) {
        requireMember(groupId, userId);
        String body = request.body().strip();
        String messageType = request.messageType() == null ? "TEXT" : request.messageType();
        if (!"TEXT".equals(messageType) && !"POLL".equals(messageType)) {
            throw new GroupChatInvalidMessageException("Message type is invalid");
        }
        List<String> options = validatedOptions(messageType, request.options());
        if (body.isBlank() || body.length() > properties.maxMessageLength()
                || body.codePoints().anyMatch(value -> Character.isISOControl(value)
                        && value != '\n' && value != '\r' && value != '\t')) {
            throw new GroupChatInvalidMessageException("Message must contain valid text");
        }

        var existing = messages.findById(request.messageId());
        if (existing.isPresent()) return sameMessage(existing.get(), groupId, userId,
            body, messageType, options, request.replyToMessageId());

        requireReplyTarget(groupId, request.replyToMessageId());
        try {
            GroupChatMessage saved = messages.insert(request.messageId(), groupId, userId,
                body, messageType, Instant.now(), request.replyToMessageId());
            if ("POLL".equals(messageType) && polls.snapshot(saved.id(), userId).isEmpty()) {
                polls.create(saved.id(), options);
            }
            GroupChatMessageResponse response = sameMessage(saved, groupId, userId,
                    body, messageType, options, request.replyToMessageId());
                if ("POLL".equals(messageType) || request.replyToMessageId() != null) {
                messages.setPayload(saved.id(), payload(response, messages.eventSequence(saved.id())));
            }
            log.info("Saved group chat message {} at sequence {} in conversation {}",
                    response.id(), response.sequence(), groupId);
            return response;
        } catch (DataIntegrityViolationException exception) {
            throw new GroupChatConflictException();
        }
    }

    @Override
    @Transactional
    public GroupChatMessageResponse vote(UUID groupId, UUID userId, UUID messageId,
                                         GroupChatPollVoteRequest request) {
        requireMember(groupId, userId);
        GroupChatMessage message = requirePoll(groupId, messageId);
        boolean changed = polls.vote(messageId, userId, request.optionId(), Instant.now());
        GroupChatMessageResponse response = response(message, userId);
        if (changed) publishUpdate(response);
        return response;
    }

    @Override
    @Transactional
    public GroupChatMessageResponse closePoll(UUID groupId, UUID userId, UUID messageId) {
        requireMember(groupId, userId);
        GroupChatMessage message = requirePoll(groupId, messageId);
        if (!userId.equals(message.senderId())) throw new GroupChatForbiddenException();
        boolean changed = polls.close(messageId, Instant.now());
        GroupChatMessageResponse response = response(message, userId);
        if (changed) publishUpdate(response);
        return response;
    }

    @Override
    @Transactional(readOnly = true)
    public long eventCursor(UUID groupId, UUID userId) {
        requireMember(groupId, userId);
        return messages.eventCursor(groupId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupChatEventResponse> events(UUID groupId, UUID userId,
                                               long afterEventSequence, Integer limit) {
        requireMember(groupId, userId);
        if (afterEventSequence < 0) throw new GroupChatInvalidMessageException("Event cursor is invalid");
        int pageSize = limit == null ? properties.pageSize() : limit;
        if (pageSize < 1 || pageSize > properties.pageSize()) {
            throw new GroupChatInvalidMessageException("Event page size is invalid");
        }
        Map<UUID, GroupChatMessageResponse> currentMessages = new HashMap<>();
        return messages.eventsAfter(groupId, afterEventSequence, pageSize).stream()
                .map(event -> new GroupChatEventResponse(event.eventSequence(),
                        currentMessages.computeIfAbsent(event.messageId(), id ->
                                response(messages.findById(id).orElseThrow(), userId))))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupChatMessageResponse> messages(UUID groupId, UUID userId, Long afterSequence,
                                                   Long beforeSequence, Integer limit) {
        requireMember(groupId, userId);
        if (afterSequence != null && beforeSequence != null) {
            throw new GroupChatInvalidMessageException("Choose one message cursor");
        }
        if ((afterSequence != null && afterSequence < 0)
                || (beforeSequence != null && beforeSequence < 1)) {
            throw new GroupChatInvalidMessageException("Message cursor is invalid");
        }
        int pageSize = limit == null ? properties.pageSize() : limit;
        if (pageSize < 1 || pageSize > properties.pageSize()) {
            throw new GroupChatInvalidMessageException("Message page size is invalid");
        }

        List<GroupChatMessage> page = afterSequence != null
                ? messages.after(groupId, afterSequence, pageSize)
                : beforeSequence != null
                ? messages.before(groupId, beforeSequence, pageSize)
                : messages.latest(groupId, pageSize);
        return page.stream().map(message -> response(message, userId)).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public GroupChatMediaPage media(UUID groupId, UUID userId,
            String type, Long beforeSequence, Integer limit) {
        requireMember(groupId, userId);
        if (type == null || !List.of("IMAGE", "VIDEO", "DOCUMENT").contains(type)) {
            throw new GroupChatInvalidMessageException("Choose images, videos or documents");
        }
        if (beforeSequence != null && beforeSequence < 1) throw new GroupChatInvalidMessageException("Media cursor is invalid");
        int pageSize = limit == null ? Math.min(24, properties.pageSize()) : limit;
        if (pageSize < 1 || pageSize > properties.pageSize()) throw new GroupChatInvalidMessageException("Media page size is invalid");
        var found = messages.media(groupId, type, beforeSequence, pageSize + 1);
        var page = found.stream().limit(pageSize).map(message -> response(message, userId)).toList();
        Long next = found.size() > pageSize ? page.getLast().sequence() : null;
        return new GroupChatMediaPage(page, next);
    }

    @Override
    @Transactional(readOnly = true)
    public GroupChatSocketTicket socketTicket(UUID groupId, UUID userId) {
        requireMember(groupId, userId);
        Instant now = Instant.now();
        Instant expiresAt = now.plus(properties.socketTokenTtl());
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(loginProperties.issuer())
                .subject(userId.toString())
                .audience(List.of(loginProperties.audience()))
                .issuedAt(now)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .claim("token_use", "group_chat")
                .claim("conversation_id", groupId.toString())
                .build();
        String token = jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new GroupChatSocketTicket(token, groupId, expiresAt);
    }

    private GroupChatMessageResponse sameMessage(GroupChatMessage message, UUID groupId,
                                                 UUID userId, String body, String messageType,
                             List<String> options, UUID replyToMessageId) {
        if (!groupId.equals(message.conversationId()) || !userId.equals(message.senderId())
            || !body.equals(message.body()) || !messageType.equals(message.messageType())
            || !Objects.equals(message.replyToMessageId(), replyToMessageId)) {
            throw new GroupChatConflictException();
        }
        GroupChatMessageResponse response = response(message, userId);
        if ("POLL".equals(messageType) && !response.poll().options().stream()
                .map(option -> option.label()).toList().equals(options)) {
            throw new GroupChatConflictException();
        }
        return response;
    }

    private List<String> validatedOptions(String messageType, List<String> requested) {
        if ("TEXT".equals(messageType)) {
            if (requested != null && !requested.isEmpty()) {
                throw new GroupChatInvalidMessageException("Text messages cannot have poll options");
            }
            return List.of();
        }
        if (requested == null || requested.size() < 2
                || requested.size() > properties.maxPollOptions()) {
            throw new GroupChatInvalidMessageException("Poll needs 2 to "
                    + properties.maxPollOptions() + " options");
        }
        List<String> labels = requested.stream().map(value -> value == null ? "" : value.strip()).toList();
        var unique = new HashSet<String>();
        for (String label : labels) {
            if (label.isBlank() || label.length() > properties.maxPollOptionLength()
                    || label.codePoints().anyMatch(Character::isISOControl)
                    || !unique.add(label.toLowerCase(Locale.ROOT))) {
                throw new GroupChatInvalidMessageException("Poll options must be distinct, nonblank text of up to "
                        + properties.maxPollOptionLength() + " characters");
            }
        }
        return labels;
    }

    private GroupChatMessage requirePoll(UUID groupId, UUID messageId) {
        GroupChatMessage message = messages.findById(messageId)
                .filter(found -> groupId.equals(found.conversationId()) && "POLL".equals(found.messageType()))
                .orElseThrow(GroupChatPollNotFoundException::new);
        return message;
    }

    private GroupChatMessageResponse response(GroupChatMessage message, UUID viewerId) {
        GroupChatReplyResponse reply = message.replyToMessageId() == null ? null
                : messages.findById(message.replyToMessageId())
                .filter(parent -> parent.conversationId().equals(message.conversationId()))
                .map(GroupChatReplyResponse::from).orElse(null);

        return GroupChatMessageResponse.from(
                message,
                "POLL".equals(message.messageType())
                        ? polls.snapshot(message.id(), viewerId).orElseThrow() : null,
                "IMAGE".equals(message.messageType())
                        ? imageResponse(images.findByMessageId(message.id()).orElseThrow()) : null,
                "VIDEO".equals(message.messageType())
                        ? videoResponse(videos.findByMessageId(message.id()).orElseThrow()) : null,
                message.location(),
                reply
        );
    }

    private GroupChatMessageResponse sameImage(GroupChatMessage message, UUID groupId,
                                       UUID userId, String body, String sha256, UUID replyToMessageId) {
        if (!groupId.equals(message.conversationId()) || !userId.equals(message.senderId())
                || !"IMAGE".equals(message.messageType()) || !body.equals(message.body())
                    || !Objects.equals(message.replyToMessageId(), replyToMessageId)
                || !images.findByMessageId(message.id())
                        .map(found -> sha256.equals(found.contentSha256())).orElse(false)) {
            throw new GroupChatConflictException();
        }
        return response(message, userId);
    }

    private GroupChatMessageResponse sameVideo(GroupChatMessage message, UUID groupId,
                                               UUID userId, String body, String sha256, UUID replyToMessageId) {
        if (!groupId.equals(message.conversationId()) || !userId.equals(message.senderId())
                || !"VIDEO".equals(message.messageType()) || !body.equals(message.body())
                || !Objects.equals(message.replyToMessageId(), replyToMessageId)
                || !videos.findByMessageId(message.id())
                .map(found -> sha256.equals(found.contentSha256())).orElse(false)) {
            throw new GroupChatConflictException();
        }
        return response(message, userId);
    }

    private GroupChatVideoResponse videoResponse(GroupChatVideo video)
    {
        return new GroupChatVideoResponse(videoStorage.signedUrl(video.imagekitFilePath()),
                video.durationSeconds());
    }

    private GroupChatImageResponse imageResponse(GroupChatImage image) {
        return new GroupChatImageResponse(imageStorage.signedUrl(image.filePath()),
                image.width(), image.height());
    }

    private void publishUpdate(GroupChatMessageResponse response) {
        long eventSequence = messages.nextEventSequence(response.conversationId());
        UUID eventId = UUID.randomUUID();
        messages.enqueueEvent(eventId, response.id(), response.conversationId(), response.sequence(),
                eventSequence, payload(response, eventSequence), Instant.now());
        log.info("Saved poll update event {} for message {} at event sequence {}",
                eventId, response.id(), eventSequence);
    }

    private String payload(GroupChatMessageResponse response, long eventSequence) {
        var poll = response.poll();
        var publicPoll = poll == null ? null : new services.applicationapi.tripplan.dto.GroupChatPollResponse(
                poll.revision(), poll.closedAt(), null, poll.options());
        return mapper.writeValueAsString(new PollChatEvent("GROUP_CHAT_MESSAGE", response.id(),
                response.conversationId(), response.sequence(), eventSequence, response.senderId(),
                response.senderName(), response.body(), response.createdAt(),
                response.messageType(), publicPoll, response.image(), response.video(),
                response.location(), response.replyTo(), response.document(), response.forwarded()));
    }

    private record PollChatEvent(String type, UUID messageId, UUID conversationId,
                                 long sequence, long eventSequence, UUID senderId,
                                 String senderName, String body, Instant createdAt,
                                 String messageType,
                                 services.applicationapi.tripplan.dto.GroupChatPollResponse poll,
                                 GroupChatImageResponse image,
                                 GroupChatVideoResponse video,
                                 GroupChatLocationResponse location,
                                 GroupChatReplyResponse replyTo,
                                 GroupChatDocumentMetadata document,
                                 boolean forwarded) {
    }

    private void requireReplyTarget(UUID groupId, UUID messageId) {
        if (messageId == null) return;
        if (messages.findById(messageId).filter(parent -> groupId.equals(parent.conversationId())).isEmpty()) {
            throw new GroupChatInvalidMessageException("Reply target is not available in this group");
        }
    }

    private record ImageSendResult(GroupChatMessageResponse response, boolean usedUpload) {
    }

    private record VideoSendResult(GroupChatMessageResponse response, boolean usedUpload) {
    }

    private void requireMember(UUID groupId, UUID userId) {
        if (!members.existsByGroup_IdAndUser_Id(groupId, userId)) {
            throw new TripGroupNotFoundException();
        }
    }
}
