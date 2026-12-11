package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import services.applicationapi.tripplan.configurations.TripGroupProperties;
import services.applicationapi.tripplan.dto.TripGroupMemberResponse;
import services.applicationapi.tripplan.dto.TripGroupResponse;
import services.applicationapi.tripplan.model.GroupRole;
import services.applicationapi.tripplan.model.TripPlanGroup;
import services.applicationapi.tripplan.model.TripPlanGroupMember;
import services.applicationapi.tripplan.repository.TripPlanGroupMemberRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupPictureRepository;
import services.applicationapi.tripplan.repository.TripPlanGroupRepository;
import services.applicationapi.tripplan.service.exceptions.InvalidTripGroupException;
import services.applicationapi.tripplan.service.exceptions.TripGroupForbiddenException;
import services.applicationapi.tripplan.service.exceptions.TripGroupMemberNotFoundException;
import services.applicationapi.tripplan.service.exceptions.TripGroupNotFoundException;
import services.applicationapi.tripplan.service.exceptions.TripPlanAuthenticationException;
import services.applicationapi.tripplan.service.tripgroup.TripGroupServiceImpl;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

class TripGroupServiceTest {
    private TripPlanGroupRepository groups;
    private TripPlanGroupMemberRepository members;
    private TripPlanGroupPictureRepository pictures;
    private UserRepository users;
    private TripGroupServiceImpl service;

    @BeforeEach
    void setup() {
        groups = mock(TripPlanGroupRepository.class);
        members = mock(TripPlanGroupMemberRepository.class);
        pictures = mock(TripPlanGroupPictureRepository.class);
        users = mock(UserRepository.class);
        TripGroupProperties properties = new TripGroupProperties(
                2_097_152L, 12_000_000L, 512, Duration.ofDays(7), 10, "trip-group-plan-notifications-topic");
        service = new TripGroupServiceImpl(groups, members, pictures, users, properties);
    }

    private static byte[] pngBytes(int width, int height) throws Exception {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        g.setColor(Color.GREEN);
        g.fillRect(0, 0, width, height);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    @Test
    void createValidatesUserAndFieldsAndNormalizesOptionalPicture() throws Exception {
        User creator = new User("Alex", "Pop", null);
        when(users.findById(creator.getId())).thenReturn(Optional.of(creator));
        when(groups.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(members.save(any())).thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile pic = new MockMultipartFile("picture", "group.png", "image/png", pngBytes(600, 600));
        TripGroupResponse created = service.create(creator.getId(), "  Alpine Trip  ", "Summer hike", pic);

        assertThat(created.name()).isEqualTo("Alpine Trip");
        assertThat(created.memberRole()).isEqualTo(GroupRole.ADMIN);
        assertThat(created.pictureUrl()).startsWith("/api/trip-plan-groups/");
        verify(pictures).save(any());

        UUID missingUser = UUID.randomUUID();
        when(users.findById(missingUser)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.create(missingUser, "Trip", null, null))
                .isInstanceOf(TripPlanAuthenticationException.class);

        assertThatThrownBy(() -> service.create(creator.getId(), "   ", null, null))
                .isInstanceOf(InvalidTripGroupException.class);
    }

    @Test
    void updateEnforcesAdminRoleAndRejectsSimultaneousReplaceAndRemove() throws Exception {
        User admin = new User("Alex", "Pop", null);
        User memberUser = new User("Dana", "Ionescu", null);
        TripPlanGroup group = new TripPlanGroup(admin, "Old Name", "Desc");
        TripPlanGroupMember regularMember = new TripPlanGroupMember(group, memberUser, GroupRole.MEMBER);
        TripPlanGroupMember adminMember = new TripPlanGroupMember(group, admin, GroupRole.ADMIN);

        when(groups.findByIdForUpdate(group.getId())).thenReturn(Optional.of(group));
        when(members.findByGroup_IdAndUser_Id(group.getId(), memberUser.getId()))
                .thenReturn(Optional.of(regularMember));
        when(members.findByGroup_IdAndUser_Id(group.getId(), admin.getId()))
                .thenReturn(Optional.of(adminMember));

        assertThatThrownBy(() -> service.update(group.getId(), memberUser.getId(), "New", null, null, false))
                .isInstanceOf(TripGroupForbiddenException.class);

        MockMultipartFile pic = new MockMultipartFile("picture", "group.png", "image/png", pngBytes(100, 100));
        assertThatThrownBy(() -> service.update(group.getId(), admin.getId(), "New", null, pic, true))
                .isInstanceOf(InvalidTripGroupException.class);

        UUID missingGroup = UUID.randomUUID();
        when(groups.findByIdForUpdate(missingGroup)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.update(missingGroup, admin.getId(), "New", null, null, false))
                .isInstanceOf(TripGroupNotFoundException.class);
    }

    @Test
    void listMembersFormatsDisplayNamesAndRequiresMembership() {
        User withUsername = new User("Alex", "Pop", null);
        withUsername.updateProfile("  alex_p  ", "Alex", "Pop", null);
        User fullName = new User("Dana", "Ionescu", null);
        User blank = new User(" ", null, null);
        TripPlanGroup group = new TripPlanGroup(withUsername, "Trip", null);

        when(members.existsByGroup_IdAndUser_Id(group.getId(), withUsername.getId())).thenReturn(true);
        when(members.existsByGroup_IdAndUser_Id(group.getId(), blank.getId())).thenReturn(false);
        when(members.findAllByGroupIdWithUser(group.getId())).thenReturn(List.of(
                new TripPlanGroupMember(group, withUsername, GroupRole.ADMIN),
                new TripPlanGroupMember(group, fullName, GroupRole.MEMBER),
                new TripPlanGroupMember(group, blank, GroupRole.MEMBER)
        ));

        List<TripGroupMemberResponse> listed = service.listMembers(group.getId(), withUsername.getId());
        assertThat(listed).extracting(TripGroupMemberResponse::displayName)
                .containsExactly("alex_p", "Dana Ionescu", "Member");
        assertThat(listed).extracting(TripGroupMemberResponse::role)
                .containsExactly(GroupRole.ADMIN, GroupRole.MEMBER, GroupRole.MEMBER);

        assertThatThrownBy(() -> service.listMembers(group.getId(), blank.getId()))
                .isInstanceOf(TripGroupNotFoundException.class);
    }

    @Test
    void assignRolePromotesMemberAndEnforcesAdminAndValidation() {
        User admin = new User("Alex", "Pop", null);
        User memberUser = new User("Dana", "Ionescu", null);
        UUID outsiderId = UUID.randomUUID();
        TripPlanGroup group = new TripPlanGroup(admin, "Trip", null);
        TripPlanGroupMember adminMember = new TripPlanGroupMember(group, admin, GroupRole.ADMIN);
        TripPlanGroupMember targetMember = new TripPlanGroupMember(group, memberUser, GroupRole.MEMBER);

        when(groups.findByIdForUpdate(group.getId())).thenReturn(Optional.of(group));
        when(members.findByGroup_IdAndUser_Id(group.getId(), admin.getId())).thenReturn(Optional.of(adminMember));
        when(members.findByGroup_IdAndUser_Id(group.getId(), memberUser.getId())).thenReturn(Optional.of(targetMember));
        when(members.findByGroup_IdAndUser_Id(group.getId(), outsiderId)).thenReturn(Optional.empty());

        service.assignRole(group.getId(), admin.getId(), memberUser.getId(), GroupRole.ADMIN);
        assertThat(targetMember.getRole()).isEqualTo(GroupRole.ADMIN);

        // Idempotent when already ADMIN
        service.assignRole(group.getId(), admin.getId(), memberUser.getId(), GroupRole.ADMIN);
        assertThat(targetMember.getRole()).isEqualTo(GroupRole.ADMIN);

        // Non-admin caller
        TripPlanGroupMember demotedCaller = new TripPlanGroupMember(group, memberUser, GroupRole.MEMBER);
        when(members.findByGroup_IdAndUser_Id(group.getId(), memberUser.getId())).thenReturn(Optional.of(demotedCaller));
        assertThatThrownBy(() -> service.assignRole(group.getId(), memberUser.getId(), admin.getId(), GroupRole.ADMIN))
                .isInstanceOf(TripGroupForbiddenException.class);

        // Invalid target role (MEMBER)
        assertThatThrownBy(() -> service.assignRole(group.getId(), admin.getId(), memberUser.getId(), GroupRole.MEMBER))
                .isInstanceOf(InvalidTripGroupException.class);

        // Missing target member
        assertThatThrownBy(() -> service.assignRole(group.getId(), admin.getId(), outsiderId, GroupRole.ADMIN))
                .isInstanceOf(TripGroupMemberNotFoundException.class);

        // Missing group
        UUID missingGroup = UUID.randomUUID();
        when(groups.findByIdForUpdate(missingGroup)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.assignRole(missingGroup, admin.getId(), memberUser.getId(), GroupRole.ADMIN))
                .isInstanceOf(TripGroupNotFoundException.class);
    }
}
