package services.applicationapi.tripplan.service.tripgroup;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.notifications.model.NotificationDraft;
import services.applicationapi.notifications.model.NotificationTarget;
import services.applicationapi.notifications.service.NotificationInboxWriter;
import services.applicationapi.tripplan.configurations.TripGroupDirectInviteProperties;
import services.applicationapi.tripplan.dto.DirectInviteSummary;
import services.applicationapi.tripplan.dto.InviteCandidate;
import services.applicationapi.tripplan.dto.ReceivedDirectInvite;
import services.applicationapi.tripplan.dto.TripGroupResponse;
import services.applicationapi.tripplan.model.GroupRole;
import services.applicationapi.tripplan.model.TripPlanGroup;
import services.applicationapi.tripplan.model.TripPlanGroupDirectInvite;
import services.applicationapi.tripplan.model.TripPlanGroupMember;
import services.applicationapi.tripplan.repository.TripPlanGroupDirectInviteRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupRepository;
import services.applicationapi.tripplan.service.exceptions.DirectInviteConflictException;
import services.applicationapi.tripplan.service.exceptions.DirectInviteNotFoundException;
import services.applicationapi.tripplan.service.exceptions.InvalidTripGroupException;
import services.applicationapi.tripplan.service.exceptions.TripGroupForbiddenException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

@Service
public class TripGroupDirectInviteServiceImpl implements TripGroupDirectInviteService {

    private static final Logger log = LoggerFactory.getLogger(TripGroupDirectInviteServiceImpl.class);
    /** Same rule as the profile page. */
    private static final String USERNAME = "[A-Za-z0-9_]{3,50}";
    private static final String SUGGESTION_QUERY = "[A-Za-z0-9_]{2,50}";
    private static final String NOTIFICATION_SOURCE = "trip_group_invites";
    private static final String NOTIFICATION_TARGET = "trip_group_invite";
    private static final int MAX_RECEIVED = 50;
    private static final String UNAVAILABLE = "This invitation is no longer available";

    private final TripPlanGroupDirectInviteRepository invites;
    private final TripPlanGroupRepository groups;
    private final TripPlanGroupMemberRepository members;
    private final UserRepository users;
    private final TripGroupService groupService;
    private final NotificationInboxWriter inbox;
    private final TripGroupDirectInviteProperties properties;

    public TripGroupDirectInviteServiceImpl(TripPlanGroupDirectInviteRepository invites, TripPlanGroupRepository groups,
                                            TripPlanGroupMemberRepository members, UserRepository users,
                                            TripGroupService groupService, NotificationInboxWriter inbox,
                                            TripGroupDirectInviteProperties properties) {
        this.invites = invites;
        this.groups = groups;
        this.members = members;
        this.users = users;
        this.groupService = groupService;
        this.inbox = inbox;
        this.properties = properties;
    }

    @Override
    @Transactional
    public DirectInviteSummary invite(UUID groupId, UUID adminId, String username) {
        String wanted = username == null ? "" : username.trim();
        if (!wanted.matches(USERNAME)) {
            throw new InvalidTripGroupException("Enter a username of 3 to 50 letters, numbers or underscores");
        }
        // Lock order is always group, then invitation, so concurrent requests cannot deadlock.
        TripPlanGroup group = groups.findByIdForUpdate(groupId).orElseThrow(TripGroupNotFoundException::new);
        TripPlanGroupMember admin = requireAdmin(groupId, adminId);
        User invited = invites.findUserByUsername(wanted)
                .orElseThrow(() -> new DirectInviteNotFoundException("No user has the username " + wanted));
        String name = invited.getUsername();
        if (invited.getId().equals(adminId)) throw new DirectInviteConflictException("You are already in this group");
        if (members.existsByGroup_IdAndUser_Id(groupId, invited.getId())) {
            throw new DirectInviteConflictException(name + " is already in this group");
        }

        Instant now = Instant.now();
        invites.findPendingForUpdate(groupId, invited.getId()).ifPresent(existing -> {
            if (existing.waitingAt(now)) {
                throw new DirectInviteConflictException(name + " already has an invitation waiting");
            }
            existing.close(TripPlanGroupDirectInvite.EXPIRED, now);
            invites.flush();
        });
        if (invites.countWaiting(groupId, now) >= properties.maxWaiting()) {
            throw new DirectInviteConflictException("This group has too many invitations waiting. Cancel some first");
        }

        TripPlanGroupDirectInvite invite = new TripPlanGroupDirectInvite(group, invited, admin.getUser(), now,
                now.plus(properties.ttl()));
        try {
            invites.save(invite);
            invites.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new DirectInviteConflictException(name + " already has an invitation waiting");
        }
        // Written in the same transaction: if the notification fails, no invitation is left without one.
        inbox.publish(new NotificationDraft(invited.getId(), NOTIFICATION_SOURCE, "invite:" + invite.getId(),
                "TRIP", "Group invitation",
                displayName(admin.getUser()) + " invited you to join the group “" + group.getName() + "”.",
                new NotificationTarget(NOTIFICATION_TARGET, Map.of("invitationId", invite.getId().toString()))));
        log.info("Admin {} invited user {} to trip group {} (invitation {})", adminId, invited.getId(), groupId,
                invite.getId());
        return summary(invite);
    }

    @Override
    @Transactional(readOnly = true)
    public List<DirectInviteSummary> listWaiting(UUID groupId, UUID adminId) {
        requireAdmin(groupId, adminId);
        return invites.findWaitingForGroup(groupId, Instant.now()).stream().map(this::summary).toList();
    }

    @Override
    @Transactional
    public void cancel(UUID groupId, UUID inviteId, UUID adminId) {
        groups.findByIdForUpdate(groupId).orElseThrow(TripGroupNotFoundException::new);
        requireAdmin(groupId, adminId);
        TripPlanGroupDirectInvite invite = invites.findByIdForUpdate(inviteId)
                .filter(found -> found.getGroup().getId().equals(groupId))
                .orElseThrow(() -> new DirectInviteNotFoundException("Invitation was not found"));
        Instant now = Instant.now();
        if (invite.waitingAt(now)) {
            invite.close(TripPlanGroupDirectInvite.CANCELLED, now);
            log.info("Admin {} cancelled invitation {} of trip group {}", adminId, inviteId, groupId);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<InviteCandidate> suggest(UUID groupId, UUID adminId, String query) {
        requireAdmin(groupId, adminId);
        String text = query == null ? "" : query.trim();
        if (!text.matches(SUGGESTION_QUERY)) return List.of();
        // "_" is a LIKE wildcard and is allowed in usernames, so it is escaped.
        String prefix = text.toLowerCase().replace("!", "!!").replace("_", "!_").replace("%", "!%") + "%";
        List<User> found = invites.findCandidates(groupId, prefix, PageRequest.of(0, properties.maxSuggestions()));
        if (found.isEmpty()) return List.of();
        Set<UUID> waiting = Set.copyOf(invites.findWaitingUserIds(groupId,
                found.stream().map(User::getId).toList(), Instant.now()));
        return found.stream()
                .map(user -> new InviteCandidate(user.getUsername(), fullName(user), waiting.contains(user.getId())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ReceivedDirectInvite> listReceived(UUID userId) {
        Instant now = Instant.now();
        return invites.findWaitingForUser(userId, now, PageRequest.of(0, MAX_RECEIVED)).stream()
                .map(invite -> received(invite, now)).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ReceivedDirectInvite getReceived(UUID inviteId, UUID userId) {
        return received(ownInvite(invites.findById(inviteId), userId), Instant.now());
    }

    @Override
    @Transactional
    public TripGroupResponse accept(UUID inviteId, UUID userId) {
        UUID groupId = ownInvite(invites.findById(inviteId), userId).getGroup().getId();
        TripPlanGroup group = groups.findByIdForUpdate(groupId)
                .orElseThrow(() -> new DirectInviteConflictException(UNAVAILABLE));
        TripPlanGroupDirectInvite invite = ownInvite(invites.findByIdForUpdate(inviteId), userId);
        Instant now = Instant.now();
        if (!invite.waitingAt(now)) throw new DirectInviteConflictException(UNAVAILABLE);

        // The user may have joined in the meantime through a link; the invitation is then simply used.
        if (!members.existsByGroup_IdAndUser_Id(groupId, userId)) {
            User user = users.findById(userId).orElseThrow(TripPlanAuthenticationException::new);
            members.save(new TripPlanGroupMember(group, user, GroupRole.MEMBER));
        }
        invite.close(TripPlanGroupDirectInvite.ACCEPTED, now);
        log.info("User {} joined trip group {} through invitation {}", userId, groupId, inviteId);
        return groupService.get(groupId, userId);
    }

    @Override
    @Transactional
    public void decline(UUID inviteId, UUID userId) {
        TripPlanGroupDirectInvite invite = ownInvite(invites.findByIdForUpdate(inviteId), userId);
        Instant now = Instant.now();
        if (!invite.waitingAt(now)) throw new DirectInviteConflictException(UNAVAILABLE);
        invite.close(TripPlanGroupDirectInvite.DECLINED, now);
        log.info("User {} declined invitation {}", userId, inviteId);
    }

    /** Another user's invitation looks the same as a missing one. */
    private TripPlanGroupDirectInvite ownInvite(java.util.Optional<TripPlanGroupDirectInvite> found, UUID userId) {
        return found.filter(invite -> invite.getInvitedUser().getId().equals(userId))
                .orElseThrow(() -> new DirectInviteNotFoundException("Invitation was not found"));
    }

    private TripPlanGroupMember requireAdmin(UUID groupId, UUID userId) {
        TripPlanGroupMember membership = members.findByGroup_IdAndUser_Id(groupId, userId)
                .orElseThrow(TripGroupNotFoundException::new);
        if (!GroupRole.ADMIN.equals(membership.getRole())) throw new TripGroupForbiddenException();
        return membership;
    }

    private DirectInviteSummary summary(TripPlanGroupDirectInvite invite) {
        User user = invite.getInvitedUser();
        return new DirectInviteSummary(invite.getId(), user.getUsername(), fullName(user), invite.getCreatedAt(),
                invite.getExpiresAt());
    }

    private ReceivedDirectInvite received(TripPlanGroupDirectInvite invite, Instant now) {
        TripPlanGroup group = invite.getGroup();
        return new ReceivedDirectInvite(invite.getId(), group.getId(), group.getName(),
                invite.getInvitedBy() == null ? "A group admin" : displayName(invite.getInvitedBy()),
                invite.getCreatedAt(), invite.getExpiresAt(), invite.visibleStatusAt(now));
    }

    private static String displayName(User user) {
        String name = fullName(user);
        return name != null ? name : user.getUsername() != null ? user.getUsername() : "A group admin";
    }

    private static String fullName(User user) {
        String name = ((user.getFirstName() == null ? "" : user.getFirstName()) + " "
                + (user.getLastName() == null ? "" : user.getLastName())).trim();
        return name.isEmpty() ? null : name;
    }
}
