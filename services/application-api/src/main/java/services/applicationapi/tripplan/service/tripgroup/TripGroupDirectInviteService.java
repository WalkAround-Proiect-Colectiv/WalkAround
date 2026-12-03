package services.applicationapi.tripplan.service.tripgroup;

import java.util.List;
import java.util.UUID;
import services.applicationapi.tripplan.dto.DirectInviteSummary;
import services.applicationapi.tripplan.dto.InviteCandidate;
import services.applicationapi.tripplan.dto.ReceivedDirectInvite;
import services.applicationapi.tripplan.dto.TripGroupResponse;

/** Invitations sent by username. Link invitations are handled by {@link TripGroupInviteService}. */
public interface TripGroupDirectInviteService {

    DirectInviteSummary invite(UUID groupId, UUID adminId, String username);

    List<DirectInviteSummary> listWaiting(UUID groupId, UUID adminId);

    void cancel(UUID groupId, UUID inviteId, UUID adminId);

    List<InviteCandidate> suggest(UUID groupId, UUID adminId, String query);

    List<ReceivedDirectInvite> listReceived(UUID userId);

    ReceivedDirectInvite getReceived(UUID inviteId, UUID userId);

    TripGroupResponse accept(UUID inviteId, UUID userId);

    void decline(UUID inviteId, UUID userId);
}
