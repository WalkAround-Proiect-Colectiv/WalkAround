CREATE TABLE trip_plan_accommodation_amenities (
    trip_plan_id UUID NOT NULL REFERENCES trip_plans(id) ON DELETE CASCADE,
    amenity VARCHAR(32) NOT NULL,
    PRIMARY KEY (trip_plan_id, amenity)
);
