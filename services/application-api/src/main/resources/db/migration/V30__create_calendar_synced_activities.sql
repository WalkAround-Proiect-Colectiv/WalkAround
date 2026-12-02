CREATE TABLE calendar_synced_activities (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source VARCHAR(32) NOT NULL,
    source_activity_id VARCHAR(80) NOT NULL,
    title VARCHAR(160) NOT NULL CHECK (BTRIM(title) <> ''),
    description VARCHAR(2000),
    location VARCHAR(200),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    all_day BOOLEAN NOT NULL DEFAULT FALSE,
    notify_in_app BOOLEAN NOT NULL DEFAULT FALSE,
    notify_email BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT calendar_synced_activities_identity_unique UNIQUE (user_id, source, source_activity_id),
    CONSTRAINT calendar_synced_activities_time_check CHECK (ends_at > starts_at)
);

CREATE INDEX calendar_synced_activities_user_start_idx
    ON calendar_synced_activities (user_id, starts_at, id);

CREATE TABLE calendar_change_outbox (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    attempts INTEGER NOT NULL DEFAULT 0,
    published_at TIMESTAMPTZ
);

CREATE INDEX calendar_change_outbox_pending_idx
    ON calendar_change_outbox (next_attempt_at, created_at, id)
    WHERE published_at IS NULL;
