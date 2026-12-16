ALTER TABLE journal_days
    ADD COLUMN tags jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD CONSTRAINT journal_days_tags_check CHECK (
        jsonb_typeof(tags) = 'array' AND jsonb_array_length(tags) <= 8
    );
