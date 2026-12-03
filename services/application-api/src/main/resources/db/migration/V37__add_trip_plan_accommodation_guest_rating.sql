ALTER TABLE trip_plans
    ADD COLUMN accommodation_minimum_guest_rating VARCHAR(16);

ALTER TABLE trip_plans
    ADD CONSTRAINT trip_plans_accommodation_minimum_guest_rating_check
        CHECK (accommodation_minimum_guest_rating IN (
            'AT_LEAST_3_5',
            'AT_LEAST_4_0',
            'AT_LEAST_4_5'
        ));
