-- Append-only history of user event interactions (views, saves, unsaves) for recommendations.
CREATE TABLE event_interactions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_key VARCHAR(64) NOT NULL,
    locality_key VARCHAR(200) NOT NULL,
    interaction_type VARCHAR(16) NOT NULL
        CHECK (interaction_type IN ('VIEWED', 'SAVED', 'UNSAVED')),
    categories VARCHAR(300),
    title VARCHAR(300),
    occurred_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX event_interactions_user_occurred_idx
    ON event_interactions (user_id, occurred_at DESC);
