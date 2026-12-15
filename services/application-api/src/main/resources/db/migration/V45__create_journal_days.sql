CREATE TABLE journal_days (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES journal_trips(id) ON DELETE CASCADE,
    title varchar(120) NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    description varchar(4000),
    occurred_at timestamp without time zone NOT NULL,
    location_name varchar(200) NOT NULL CHECK (btrim(location_name) <> ''),
    location_detail varchar(500),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    cover_image_file_id varchar(200),
    cover_image_file_path varchar(512),
    request_fingerprint varchar(64) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX journal_days_trip_timeline_idx ON journal_days(trip_id, occurred_at, id);
