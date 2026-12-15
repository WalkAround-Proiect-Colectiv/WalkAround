ALTER TABLE journal_days DROP CONSTRAINT journal_days_description_document_check;

UPDATE journal_days d
SET description = jsonb_build_object(
    'version', 2,
    'blocks',
        jsonb_build_array(jsonb_build_object(
            'type', 'text',
            'text', COALESCE(d.description->'text', to_jsonb(''::text)),
            'runs', COALESCE(d.description->'runs', '[]'::jsonb)
        )) || COALESCE((
            SELECT jsonb_agg(jsonb_build_object('type', 'media', 'mediaId', m.id::text)
                             ORDER BY m.created_at, m.id)
            FROM journal_day_media m
            WHERE m.day_id = d.id
        ), '[]'::jsonb)
)
WHERE d.description IS NOT NULL
   OR EXISTS (SELECT 1 FROM journal_day_media m WHERE m.day_id = d.id);

ALTER TABLE journal_days ADD CONSTRAINT journal_days_description_document_check CHECK (
    description IS NULL OR ((
        jsonb_typeof(description) = 'object'
        AND jsonb_typeof(description->'version') = 'number'
        AND description->>'version' = '2'
        AND jsonb_typeof(description->'blocks') = 'array'
        AND jsonb_array_length(description->'blocks') <= 220
    ) IS TRUE)
);
