ALTER TABLE trip_plans
    ADD COLUMN accommodation_sort_order VARCHAR(16) NOT NULL DEFAULT 'LOWEST_PRICE';

ALTER TABLE trip_plans
    ADD CONSTRAINT trip_plans_accommodation_sort_order_check
        CHECK (accommodation_sort_order IN (
            'LOWEST_PRICE',
            'HIGHEST_RATING',
            'MOST_REVIEWED'
        ));
