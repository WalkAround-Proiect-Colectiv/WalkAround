CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_journal_trips_title_trgm
    ON journal_trips USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_journal_trips_destination_city_trgm
    ON journal_trips USING gin (destination_city gin_trgm_ops);