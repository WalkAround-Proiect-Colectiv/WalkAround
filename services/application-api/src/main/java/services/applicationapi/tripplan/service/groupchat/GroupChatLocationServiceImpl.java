package services.applicationapi.tripplan.service.groupchat;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.dto.GroupChatImageResponse;
import services.applicationapi.tripplan.dto.GroupChatLocationRequest;
import services.applicationapi.tripplan.dto.GroupChatLocationResponse;
import services.applicationapi.tripplan.dto.GroupChatMessageResponse;
import services.applicationapi.tripplan.dto.GroupChatPollResponse;
import services.applicationapi.tripplan.dto.GroupChatReplyResponse;
import services.applicationapi.tripplan.dto.GroupChatVideoResponse;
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
import tools.jackson.databind.ObjectMapper;

@Service
public class GroupChatLocationServiceImpl implements GroupChatLocationService {

    private static final Logger log = LoggerFactory.getLogger(GroupChatLocationServiceImpl.class);

    private final GroupChatRepository messages;
    private final GroupChatLocationRepository locations;
    private final GroupChatPollRepository polls;
    private final GroupChatImageRepository images;
    private final GroupChatVideoRepository videos;
    private final GroupChatImageStorage imageStorage;
    private final GroupChatVideoStorage videoStorage;
    private final TransactionTemplate transactions;
    private final TripPlanGroupMemberRepository members;
    private final GroupChatProperties properties;
    private final ObjectMapper mapper;

    public GroupChatLocationServiceImpl(GroupChatRepository messages, GroupChatLocationRepository locations,
                                        GroupChatPollRepository polls, GroupChatImageRepository images,
                                        GroupChatVideoRepository videos, GroupChatImageStorage imageStorage,
                                        GroupChatVideoStorage videoStorage, PlatformTransactionManager transactionManager,
                                        TripPlanGroupMemberRepository members, GroupChatProperties properties,
                                        ObjectMapper mapper) {
        this.messages = messages;
        this.locations = locations;
        this.polls = polls;
        this.images = images;
        this.videos = videos;
        this.imageStorage = imageStorage;
        this.videoStorage = videoStorage;
        this.transactions = new TransactionTemplate(transactionManager);
        this.members = members;
        this.properties = properties;
        this.mapper = mapper;
    }

    @Override
    public GroupChatMessageResponse sendLocation(UUID groupId, UUID userId, UUID messageId,
                                                 String caption, GroupChatLocationRequest location,
                                                 UUID replyToMessageId) {
        requireMember(groupId, userId);
        if (messageId == null || location == null) {
            throw new GroupChatInvalidMessageException("Message ID and location are required");
        }

        if (location.latitude() < -90 || location.latitude() > 90 ||
                location.longitude() < -180 || location.longitude() > 180) {
            throw new GroupChatInvalidMessageException("Invalid coordinates");
        }

        String body = caption == null ? "" : caption.strip();
        if (body.length() > properties.maxMessageLength()
                || body.codePoints().anyMatch(value -> Character.isISOControl(value)
                && value != '\n' && value != '\r' && value != '\t')) {
            throw new GroupChatInvalidMessageException("Message text is invalid");
        }

        var existing = messages.findById(messageId);
        if (existing.isPresent()) {
            return sameLocation(existing.get(), groupId, userId, body, location, replyToMessageId);
        }

        requireReplyTarget(groupId, replyToMessageId);

        try {
            GroupChatMessageResponse response = transactions.execute(status -> {
                requireMember(groupId, userId);
                requireReplyTarget(groupId, replyToMessageId);

                GroupChatMessage saved = messages.insert(messageId, groupId, userId,
                        body, "LOCATION", Instant.now(), replyToMessageId);

                var previousLocation = locations.findByMessageId(saved.id());
                if (previousLocation.isPresent()) {
                    return sameLocation(saved, groupId, userId, body, location, replyToMessageId);
                }

                if (!saved.conversationId().equals(groupId) || !userId.equals(saved.senderId())
                        || !"LOCATION".equals(saved.messageType()) || !body.equals(saved.body())
                        || !Objects.equals(saved.replyToMessageId(), replyToMessageId)) {
                    throw new GroupChatConflictException();
                }

                locations.insert(new GroupChatLocation(saved.id(), location.latitude(),
                        location.longitude(), location.title(), location.description()));

                GroupChatLocationResponse locResp = new GroupChatLocationResponse(
                        location.latitude(), location.longitude(), location.title(), location.description()
                );

                GroupChatMessage messageWithLocation = new GroupChatMessage(
                        saved.id(), saved.conversationId(), saved.sequence(), saved.senderId(),
                        saved.senderName(), saved.body(), saved.messageType(), saved.createdAt(),
                        saved.replyToMessageId(), saved.document(), locResp
                );

                GroupChatMessageResponse mappedResponse = buildResponse(messageWithLocation, userId);
                messages.setPayload(saved.id(), payload(mappedResponse, messages.eventSequence(saved.id())));
                return mappedResponse;
            });

            if (response == null) throw new IllegalStateException("Location message transaction failed");
            log.info("Saved group chat location message {} in conversation {}", messageId, groupId);
            return response;
        } catch (DataIntegrityViolationException exception) {
            throw new GroupChatConflictException();
        }
    }

    private GroupChatMessageResponse sameLocation(GroupChatMessage message, UUID groupId,
                                                  UUID userId, String body, GroupChatLocationRequest request,
                                                  UUID replyToMessageId) {
        if (!groupId.equals(message.conversationId()) || !userId.equals(message.senderId())
                || !"LOCATION".equals(message.messageType()) || !body.equals(message.body())
                || !Objects.equals(message.replyToMessageId(), replyToMessageId)) {
            throw new GroupChatConflictException();
        }

        locations.findByMessageId(message.id()).ifPresent(savedLoc -> {
            if (Math.abs(savedLoc.latitude() - request.latitude()) > 0.0001 ||
                    Math.abs(savedLoc.longitude() - request.longitude()) > 0.0001) {
                throw new GroupChatConflictException();
            }
        });

        return buildResponse(message, userId);
    }

    private GroupChatMessageResponse buildResponse(GroupChatMessage message, UUID viewerId) {
        GroupChatReplyResponse reply = message.replyToMessageId() == null ? null
                : messages.findById(message.replyToMessageId())
                .filter(parent -> parent.conversationId().equals(message.conversationId()))
                .map(GroupChatReplyResponse::from).orElse(null);

        GroupChatPollResponse poll = "POLL".equals(message.messageType()) ? polls.snapshot(message.id(), viewerId).orElseThrow() : null;
        GroupChatImageResponse img = "IMAGE".equals(message.messageType()) ? new GroupChatImageResponse(imageStorage.signedUrl(images.findByMessageId(message.id()).orElseThrow().filePath()), images.findByMessageId(message.id()).get().width(), images.findByMessageId(message.id()).get().height()) : null;
        GroupChatVideoResponse vid = "VIDEO".equals(message.messageType()) ? new GroupChatVideoResponse(videoStorage.signedUrl(videos.findByMessageId(message.id()).orElseThrow().imagekitFilePath()), videos.findByMessageId(message.id()).get().durationSeconds()) : null;

        return GroupChatMessageResponse.from(message, poll, img, vid, message.location(), reply);
    }

    private void requireReplyTarget(UUID groupId, UUID messageId) {
        if (messageId == null) return;
        if (messages.findById(messageId).filter(parent -> groupId.equals(parent.conversationId())).isEmpty()) {
            throw new GroupChatInvalidMessageException("Reply target is not available in this group");
        }
    }

    private void requireMember(UUID groupId, UUID userId) {
        if (!members.existsByGroup_IdAndUser_Id(groupId, userId)) {
            throw new TripGroupNotFoundException();
        }
    }

    private String payload(GroupChatMessageResponse response, long eventSequence) {
        var poll = response.poll();
        var publicPoll = poll == null ? null : new services.applicationapi.tripplan.dto.GroupChatPollResponse(
                poll.revision(), poll.closedAt(), null, poll.options());
        return mapper.writeValueAsString(new LocationChatEvent("GROUP_CHAT_MESSAGE", response.id(),
                response.conversationId(), response.sequence(), eventSequence, response.senderId(),
                response.senderName(), response.body(), response.createdAt(),
                response.messageType(), publicPoll, response.image(), response.video(), response.location(), response.replyTo()));
    }

    private record LocationChatEvent(String type, UUID messageId, UUID conversationId,
                                     long sequence, long eventSequence, UUID senderId,
                                     String senderName, String body, Instant createdAt,
                                     String messageType,
                                     GroupChatPollResponse poll,
                                     GroupChatImageResponse image,
                                     GroupChatVideoResponse video,
                                     GroupChatLocationResponse location,
                                     GroupChatReplyResponse replyTo) {
    }
}