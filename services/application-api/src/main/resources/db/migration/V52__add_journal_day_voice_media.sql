ALTER TABLE journal_day_media
    ADD COLUMN content_type varchar(30),
    ADD COLUMN size_bytes bigint;

ALTER TABLE journal_day_media DROP CONSTRAINT journal_day_media_kind_check;
ALTER TABLE journal_day_media DROP CONSTRAINT journal_day_media_duration_check;

ALTER TABLE journal_day_media
    ADD CONSTRAINT journal_day_media_kind_check CHECK (kind IN ('IMAGE', 'VIDEO', 'VOICE')),
    ADD CONSTRAINT journal_day_media_metadata_check CHECK (
        (kind = 'IMAGE' AND duration_seconds IS NULL)
        OR (kind = 'VIDEO' AND duration_seconds > 0)
        OR (kind = 'VOICE' AND duration_seconds IS NOT NULL AND duration_seconds > 0
            AND content_type IS NOT NULL AND content_type IN ('audio/mp4', 'audio/webm')
            AND size_bytes IS NOT NULL AND size_bytes > 0)
    );
