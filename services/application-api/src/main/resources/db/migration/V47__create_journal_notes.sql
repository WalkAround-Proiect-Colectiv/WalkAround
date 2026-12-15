CREATE TABLE journal_notes (
   id uuid PRIMARY KEY,
   trip_id uuid NOT NULL REFERENCES journal_trips(id) ON DELETE CASCADE,
   title varchar(120),
   content varchar(10000),
   request_fingerprint varchar(64) NOT NULL,
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz NOT NULL DEFAULT now(),
   CONSTRAINT journal_notes_non_empty_chk CHECK (
       char_length(btrim(coalesce(title, ''))) > 0
           OR char_length(btrim(coalesce(content, ''))) > 0
       )
);

CREATE INDEX journal_notes_trip_updated_idx
    ON journal_notes(trip_id, updated_at DESC, id DESC);