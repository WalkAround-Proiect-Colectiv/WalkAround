-- Invitations an admin sends to a user by username (SCRUM-79). Link invitations stay in trip_plan_group_invites.
CREATE TABLE trip_plan_group_direct_invites (
    id UUID PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES trip_plan_groups(id) ON DELETE CASCADE,
    invited_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invited_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(10) NOT NULL
        CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    responded_at TIMESTAMPTZ,
    CONSTRAINT trip_plan_group_direct_invites_expiry_check CHECK (expires_at > created_at),
    CONSTRAINT trip_plan_group_direct_invites_response_check CHECK ((status = 'PENDING') = (responded_at IS NULL))
);

-- At most one waiting invitation per user and group.
CREATE UNIQUE INDEX trip_plan_group_direct_invites_pending_unique
    ON trip_plan_group_direct_invites(group_id, invited_user_id) WHERE status = 'PENDING';

CREATE INDEX trip_plan_group_direct_invites_invited_idx
    ON trip_plan_group_direct_invites(invited_user_id, created_at DESC) WHERE status = 'PENDING';

CREATE INDEX trip_plan_group_direct_invites_group_idx
    ON trip_plan_group_direct_invites(group_id, created_at DESC) WHERE status = 'PENDING';
