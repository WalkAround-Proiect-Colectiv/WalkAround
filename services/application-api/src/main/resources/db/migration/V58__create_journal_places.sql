-- Places a user wants to visit during a private journal trip.
-- Name, type and coordinates are copied from the map database so a saved place survives a map re-import.
CREATE TABLE journal_places (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES journal_trips(id) ON DELETE CASCADE,
    poi_id varchar(40) NOT NULL CHECK (poi_id ~ '^osm:[nwr]/[1-9][0-9]{0,18}$'),
    name varchar(200) NOT NULL CHECK (btrim(name) <> ''),
    place_type varchar(80) NOT NULL CHECK (btrim(place_type) <> ''),
    address varchar(300),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT journal_places_trip_poi_key UNIQUE (trip_id, poi_id)
);
