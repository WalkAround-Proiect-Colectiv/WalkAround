ALTER TABLE calendar_reminder_schedules
    ADD COLUMN send_in_app BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN send_email BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE calendar_email_outbox (
    id UUID PRIMARY KEY,
    reminder_id UUID NOT NULL UNIQUE REFERENCES calendar_reminder_schedules(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_title VARCHAR(160) NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    offset_seconds BIGINT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ
);

CREATE INDEX calendar_email_outbox_pending_idx
    ON calendar_email_outbox (next_attempt_at, id)
    WHERE sent_at IS NULL AND failed_at IS NULL;

UPDATE calendar_reminder_schedules schedules
SET send_email = TRUE
FROM calendar_activities activity
WHERE schedules.source = 'calendar_manual'
  AND schedules.source_activity_id = activity.id::text
  AND activity.notify_email
  AND schedules.processed_at IS NULL;

UPDATE calendar_reminder_schedules schedules
SET send_email = TRUE
FROM calendar_synced_activities activity
WHERE schedules.source = activity.source
  AND schedules.source_activity_id = activity.source_activity_id
  AND activity.notify_email
  AND schedules.processed_at IS NULL;

INSERT INTO calendar_reminder_schedules
    (id, user_id, source, source_activity_id, activity_title, starts_at,
     target_key, target_params, offset_seconds, due_at, send_in_app, send_email)
SELECT gen_random_uuid(), activity.user_id, 'calendar_manual', activity.id::text,
       activity.title, activity.starts_at, 'calendar_activity',
       jsonb_build_object('activityId', activity.id::text, 'startsAt',
                          to_char(activity.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
       offsets.seconds, GREATEST(activity.starts_at - offsets.seconds * INTERVAL '1 second', CURRENT_TIMESTAMP),
       activity.notify_in_app, TRUE
FROM calendar_activities activity
CROSS JOIN (VALUES (3600::bigint), (86400::bigint)) AS offsets(seconds)
WHERE activity.notify_email AND activity.starts_at > CURRENT_TIMESTAMP
  AND (activity.starts_at - offsets.seconds * INTERVAL '1 second' > CURRENT_TIMESTAMP
       OR (offsets.seconds = 3600 AND activity.starts_at <= CURRENT_TIMESTAMP + INTERVAL '1 hour'))
ON CONFLICT (user_id, source, source_activity_id, starts_at, offset_seconds) DO NOTHING;

INSERT INTO calendar_email_outbox
    (id, reminder_id, user_id, activity_title, starts_at, offset_seconds)
SELECT gen_random_uuid(), schedules.id, schedules.user_id, schedules.activity_title,
       schedules.starts_at, schedules.offset_seconds
FROM calendar_reminder_schedules schedules
JOIN calendar_activities activity
  ON schedules.source = 'calendar_manual' AND schedules.source_activity_id = activity.id::text
WHERE activity.notify_email AND schedules.processed_at IS NOT NULL
  AND schedules.starts_at > CURRENT_TIMESTAMP
ON CONFLICT (reminder_id) DO NOTHING;

INSERT INTO calendar_reminder_schedules
    (id, user_id, source, source_activity_id, activity_title, starts_at,
     target_key, target_params, offset_seconds, due_at, send_in_app, send_email)
SELECT gen_random_uuid(), activity.user_id, activity.source, activity.source_activity_id,
       activity.title, activity.starts_at, 'calendar_activity',
       jsonb_build_object('activityId', activity.id::text, 'startsAt',
                          to_char(activity.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
       offsets.seconds, GREATEST(activity.starts_at - offsets.seconds * INTERVAL '1 second', CURRENT_TIMESTAMP),
       activity.notify_in_app, TRUE
FROM calendar_synced_activities activity
CROSS JOIN (VALUES (3600::bigint), (86400::bigint)) AS offsets(seconds)
WHERE activity.notify_email AND activity.starts_at > CURRENT_TIMESTAMP
  AND (activity.starts_at - offsets.seconds * INTERVAL '1 second' > CURRENT_TIMESTAMP
       OR (offsets.seconds = 3600 AND activity.starts_at <= CURRENT_TIMESTAMP + INTERVAL '1 hour'))
ON CONFLICT (user_id, source, source_activity_id, starts_at, offset_seconds) DO NOTHING;

INSERT INTO calendar_email_outbox
    (id, reminder_id, user_id, activity_title, starts_at, offset_seconds)
SELECT gen_random_uuid(), schedules.id, schedules.user_id, schedules.activity_title,
       schedules.starts_at, schedules.offset_seconds
FROM calendar_reminder_schedules schedules
JOIN calendar_synced_activities activity
  ON schedules.source = activity.source
 AND schedules.source_activity_id = activity.source_activity_id
WHERE activity.notify_email AND schedules.processed_at IS NOT NULL
  AND schedules.starts_at > CURRENT_TIMESTAMP
ON CONFLICT (reminder_id) DO NOTHING;
