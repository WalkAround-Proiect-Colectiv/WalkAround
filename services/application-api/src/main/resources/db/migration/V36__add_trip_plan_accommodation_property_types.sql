CREATE TABLE trip_plan_accommodation_property_types (
    trip_plan_id UUID NOT NULL REFERENCES trip_plans(id) ON DELETE CASCADE,
    property_type VARCHAR(32) NOT NULL,
    PRIMARY KEY (trip_plan_id, property_type)
);

INSERT INTO trip_plan_accommodation_property_types (trip_plan_id, property_type)
SELECT id, accommodation_property_type
FROM trip_plans
WHERE accommodation_property_type IS NOT NULL;

ALTER TABLE trip_plans DROP COLUMN accommodation_property_type;
