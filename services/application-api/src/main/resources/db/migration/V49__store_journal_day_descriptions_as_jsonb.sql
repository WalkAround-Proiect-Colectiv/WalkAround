ALTER TABLE journal_days
    ALTER COLUMN description TYPE jsonb
    USING CASE
        WHEN description IS NULL OR btrim(description) = '' THEN NULL
        WHEN left(description, length('WA_RICH_TEXT_V1:')) = 'WA_RICH_TEXT_V1:'
            THEN substring(description FROM length('WA_RICH_TEXT_V1:') + 1)::jsonb
        ELSE jsonb_build_object('version', 1, 'text', description, 'runs', '[]'::jsonb)
    END;

ALTER TABLE journal_days
    ADD CONSTRAINT journal_days_description_document_check CHECK (
        description IS NULL OR ((
            jsonb_typeof(description) = 'object'
            AND jsonb_typeof(description->'version') = 'number'
            AND description->>'version' = '1'
            AND jsonb_typeof(description->'text') = 'string'
            AND char_length(description->>'text') <= 4000
            AND jsonb_typeof(description->'runs') = 'array'
            AND jsonb_array_length(CASE
                WHEN jsonb_typeof(description->'runs') = 'array' THEN description->'runs'
                ELSE '[]'::jsonb
            END) <= 200
        ) IS TRUE)
    );
