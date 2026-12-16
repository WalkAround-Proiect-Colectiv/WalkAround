CREATE TABLE journal_wish_list_cities (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city_name varchar(100) NOT NULL CHECK (btrim(city_name) <> ''),
    country_code varchar(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX journal_wish_list_owner_city_idx
    ON journal_wish_list_cities (owner_id, country_code, lower(city_name));
CREATE INDEX journal_wish_list_owner_created_idx
    ON journal_wish_list_cities (owner_id, created_at DESC, id DESC);
