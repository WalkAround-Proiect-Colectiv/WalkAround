CREATE TABLE calendar_reminder_schedules (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source VARCHAR(32) NOT NULL,
    source_activity_id VARCHAR(80) NOT NULL,
    activity_title VARCHAR(160) NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    target_key VARCHAR(64) NOT NULL,
    target_params JSONB NOT NULL DEFAULT '{}'::jsonb,
    offset_seconds BIGINT NOT NULL CHECK (offset_seconds > 0),
    due_at TIMESTAMPTZ NOT NULL,
    processed_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    CONSTRAINT calendar_reminder_schedule_unique
        UNIQUE (user_id, source, source_activity_id, starts_at, offset_seconds)
);

CREATE INDEX calendar_reminder_schedules_due_idx
    ON calendar_reminder_schedules (due_at, id)
    WHERE processed_at IS NULL;

INSERT INTO calendar_reminder_schedules
    (id, user_id, source, source_activity_id, activity_title, starts_at,
     target_key, target_params, offset_seconds, due_at)
SELECT gen_random_uuid(), activity.user_id, 'calendar_manual', activity.id::text,
       activity.title, activity.starts_at, 'calendar_activity',
       jsonb_build_object('activityId', activity.id::text, 'startsAt',
                          to_char(activity.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
       offsets.seconds,
       GREATEST(activity.starts_at - offsets.seconds * INTERVAL '1 second', CURRENT_TIMESTAMP)
FROM calendar_activities activity
CROSS JOIN (VALUES (3600::bigint), (86400::bigint)) AS offsets(seconds)
WHERE activity.notify_in_app
  AND activity.starts_at > CURRENT_TIMESTAMP
  AND (activity.starts_at - offsets.seconds * INTERVAL '1 second' > CURRENT_TIMESTAMP
       OR (offsets.seconds = 3600 AND activity.starts_at <= CURRENT_TIMESTAMP + INTERVAL '1 hour'));
