-- Forwarded media messages reference the same cloud object instead of re-uploading.
-- Replace 1:1 UNIQUE constraints with standard indexes for fast lookup and safe future cleanup.
DO $$
DECLARE
r RECORD;
    cols TEXT;
BEGIN
FOR r IN
SELECT c.conrelid, c.conrelid::regclass AS table_name, c.conname, c.conkey
FROM pg_constraint c
WHERE c.contype = 'u'
  AND c.conrelid IN (
                     'trip_group_chat_images'::regclass,
                     'trip_group_chat_videos'::regclass,
                     'trip_group_chat_documents'::regclass
    )
    LOOP
SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY u.ord)
INTO cols
FROM unnest(r.conkey) WITH ORDINALITY AS u(attnum, ord)
         JOIN pg_attribute a
              ON a.attrelid = r.conrelid
                  AND a.attnum = u.attnum;

EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.table_name, r.conname);
EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s)', left(r.conname, 59) || '_idx', r.table_name, cols);
END LOOP;
END $$;