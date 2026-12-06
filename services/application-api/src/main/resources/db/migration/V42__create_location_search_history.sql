CREATE TABLE location_searches (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query VARCHAR(200) NOT NULL,
    query_key VARCHAR(200) NOT NULL,
    searched_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT location_searches_user_query_unique UNIQUE (user_id, query_key),
    CONSTRAINT location_searches_query_check CHECK (length(btrim(query)) > 0)
);

CREATE INDEX location_searches_user_recent_idx
    ON location_searches (user_id, searched_at DESC, id DESC);

CREATE TABLE location_views (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    detail VARCHAR(300) NOT NULL DEFAULT '',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    viewed_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT location_views_user_place_unique UNIQUE (user_id, name, latitude, longitude),
    CONSTRAINT location_views_name_check CHECK (length(btrim(name)) > 0),
    CONSTRAINT location_views_latitude_check CHECK (latitude BETWEEN -90 AND 90),
    CONSTRAINT location_views_longitude_check CHECK (longitude BETWEEN -180 AND 180)
);

CREATE INDEX location_views_user_recent_idx
    ON location_views (user_id, viewed_at DESC, id DESC);
