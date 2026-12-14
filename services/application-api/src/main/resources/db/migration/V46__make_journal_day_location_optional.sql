ALTER TABLE journal_days
    ALTER COLUMN location_name DROP NOT NULL,
    ALTER COLUMN latitude DROP NOT NULL,
    ALTER COLUMN longitude DROP NOT NULL;

ALTER TABLE journal_days
    ADD CONSTRAINT journal_days_location_complete CHECK (
        (location_name IS NULL AND location_detail IS NULL AND latitude IS NULL AND longitude IS NULL)
        OR (location_name IS NOT NULL AND latitude IS NOT NULL AND longitude IS NOT NULL)
    );
