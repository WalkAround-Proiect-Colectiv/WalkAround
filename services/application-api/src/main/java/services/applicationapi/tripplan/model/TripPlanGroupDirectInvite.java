package services.applicationapi.tripplan.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import services.applicationapi.user.model.User;

/** An invitation sent to one user by username. It waits until the user accepts or declines it. */
@Entity
@Table(name = "trip_plan_group_direct_invites")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TripPlanGroupDirectInvite {

    public static final String PENDING = "PENDING";
    public static final String ACCEPTED = "ACCEPTED";
    public static final String DECLINED = "DECLINED";
    public static final String CANCELLED = "CANCELLED";
    public static final String EXPIRED = "EXPIRED";

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private TripPlanGroup group;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invited_user_id", nullable = false)
    private User invitedUser;

    /** Null when the admin's account was deleted. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invited_by_user_id")
    private User invitedBy;

    @Column(nullable = false, length = 10)
    private String status;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    private Instant respondedAt;

    public TripPlanGroupDirectInvite(TripPlanGroup group, User invitedUser, User invitedBy,
                                     Instant createdAt, Instant expiresAt) {
        this.id = UUID.randomUUID();
        this.group = group;
        this.invitedUser = invitedUser;
        this.invitedBy = invitedBy;
        this.status = PENDING;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public boolean waitingAt(Instant now) {
        return PENDING.equals(status) && expiresAt.isAfter(now);
    }

    /** The status a user sees: a waiting invitation past its expiry is shown as expired. */
    public String visibleStatusAt(Instant now) {
        return PENDING.equals(status) && !expiresAt.isAfter(now) ? EXPIRED : status;
    }

    public void close(String newStatus, Instant now) {
        this.status = newStatus;
        this.respondedAt = now;
    }
}
