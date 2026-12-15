CREATE TABLE journal_day_media (
    id uuid PRIMARY KEY,
    day_id uuid NOT NULL REFERENCES journal_days(id) ON DELETE CASCADE,
    kind varchar(5) NOT NULL CHECK (kind IN ('IMAGE', 'VIDEO')),
    file_id varchar(200) NOT NULL,
    file_path varchar(512) NOT NULL,
    sha256 varchar(64) NOT NULL,
    duration_seconds integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT journal_day_media_duration_check CHECK (
        (kind = 'IMAGE' AND duration_seconds IS NULL)
        OR (kind = 'VIDEO' AND duration_seconds > 0)
    )
);

CREATE INDEX journal_day_media_day_order_idx ON journal_day_media(day_id, created_at, id);
