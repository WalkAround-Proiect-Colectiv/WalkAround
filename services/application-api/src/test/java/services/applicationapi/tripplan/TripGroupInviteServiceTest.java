package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.tripplan.configurations.TripGroupProperties;
import services.applicationapi.tripplan.dto.TripGroupInviteResponse;
import services.applicationapi.tripplan.dto.TripGroupInviteSummary;
import services.applicationapi.tripplan.model.GroupRole;
import services.applicationapi.tripplan.model.TripPlanGroup;
import services.applicationapi.tripplan.model.TripPlanGroupInvite;
import services.applicationapi.tripplan.model.TripPlanGroupMember;
import services.applicationapi.tripplan.repository.TripPlanGroupInviteRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupPictureRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupRepository;
import services.applicationapi.tripplan.service.exceptions.TripGroupForbiddenException;
import services.applicationapi.tripplan.service.exceptions.TripGroupInviteLimitException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.tripgroup.TripGroupInviteServiceImpl;
import services.applicationapi.tripplan.service.tripgroup.TripGroupService;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

class TripGroupInviteServiceTest {
    private TripPlanGroupInviteRepository invites;
    private TripPlanGroupRepository groups;
    private TripPlanGroupMemberRepository members;
    private TripGroupInviteServiceImpl service;

    @BeforeEach
    void setup() {
        invites = mock(TripPlanGroupInviteRepository.class);
        groups = mock(TripPlanGroupRepository.class);
        members = mock(TripPlanGroupMemberRepository.class);
        TripGroupProperties properties = new TripGroupProperties(
                2_097_152L, 12_000_000L, 512, Duration.ofDays(7), 2, "trip-group-plan-notifications-topic");
        service = new TripGroupInviteServiceImpl(
                invites, groups, members, mock(TripPlanGroupPictureRepository.class),
                mock(UserRepository.class), mock(TripGroupService.class), properties);
    }

    @Test
    void createEnforcesAdminAndActiveInviteLimit() {
        User admin = new User("Alex", "Pop", null);
        User regular = new User("Dana", "Ionescu", null);
        TripPlanGroup group = new TripPlanGroup(admin, "Group", null);

        when(groups.findByIdForUpdate(group.getId())).thenReturn(Optional.of(group));
        when(members.findByGroup_IdAndUser_Id(group.getId(), admin.getId()))
                .thenReturn(Optional.of(new TripPlanGroupMember(group, admin, GroupRole.ADMIN)));
        when(members.findByGroup_IdAndUser_Id(group.getId(), regular.getId()))
                .thenReturn(Optional.of(new TripPlanGroupMember(group, regular, GroupRole.MEMBER)));
        when(invites.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> service.create(group.getId(), regular.getId()))
                .isInstanceOf(TripGroupForbiddenException.class);

        when(invites.countByGroup_IdAndUsedAtIsNullAndRevokedAtIsNullAndExpiresAtAfter(eq(group.getId()), any()))
                .thenReturn(1L);
        TripGroupInviteResponse created = service.create(group.getId(), admin.getId());
        assertThat(created.token()).isNotBlank();
        assertThat(created.expiresAt()).isAfter(Instant.now());

        when(invites.countByGroup_IdAndUsedAtIsNullAndRevokedAtIsNullAndExpiresAtAfter(eq(group.getId()), any()))
                .thenReturn(2L);
        assertThatThrownBy(() -> service.create(group.getId(), admin.getId()))
                .isInstanceOf(TripGroupInviteLimitException.class);
    }

    @Test
    void listRequiresAdminAndMapsSummaries() {
        User admin = new User("Alex", "Pop", null);
        TripPlanGroup group = new TripPlanGroup(admin, "Group", null);
        TripPlanGroupInvite invite = new TripPlanGroupInvite(
                group, admin, "hash", Instant.now(), Instant.now().plusSeconds(3600));

        when(members.findByGroup_IdAndUser_Id(group.getId(), admin.getId()))
                .thenReturn(Optional.of(new TripPlanGroupMember(group, admin, GroupRole.ADMIN)));
        when(invites.findTop50ByGroup_IdOrderByCreatedAtDesc(group.getId())).thenReturn(List.of(invite));

        List<TripGroupInviteSummary> summaries = service.list(group.getId(), admin.getId());
        assertThat(summaries).hasSize(1);
        assertThat(summaries.get(0).id()).isEqualTo(invite.getId());

        UUID outsider = UUID.randomUUID();
        when(members.findByGroup_IdAndUser_Id(group.getId(), outsider)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.list(group.getId(), outsider))
                .isInstanceOf(TripGroupNotFoundException.class);
    }
}
