CREATE TABLE preference_categories (
    id VARCHAR(50) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    display_order INTEGER NOT NULL
);

INSERT INTO preference_categories (id, title, display_order) VALUES
    ('trips', 'Trips & travel planning', 1),
    ('local_mobility', 'Getting around', 2),
    ('activities', 'Activities & sightseeing', 3),
    ('events', 'Events', 4),
    ('food', 'Food & dining', 5),
    ('safety', 'Safety & quality', 6),
    ('accessibility', 'Accessibility & practical needs', 7),
    ('weather', 'Weather & environment', 8);

ALTER TABLE preference_questions
    ADD COLUMN category_id VARCHAR(50) REFERENCES preference_categories(id),
    ADD COLUMN selection_mode VARCHAR(16) NOT NULL DEFAULT 'MULTIPLE' CHECK (selection_mode IN ('SINGLE', 'MULTIPLE')),
    ADD COLUMN description VARCHAR(500);

UPDATE preference_questions
SET category_id = 'activities',
    title = 'Which activities do you enjoy?',
    display_order = 1
WHERE id = 'hobbies';

UPDATE preference_questions
SET category_id = 'events',
    title = 'Which events interest you?',
    display_order = 1
WHERE id = 'cultural_events';

INSERT INTO preference_questions (id, category_id, title, display_order, selection_mode) VALUES
    ('trip_transport', 'trips', 'How do you prefer to travel between cities?', 1, 'MULTIPLE'),
    ('trip_budget', 'trips', 'What is your usual travel budget?', 2, 'SINGLE'),
    ('trip_style', 'trips', 'What kind of trips do you enjoy?', 3, 'MULTIPLE'),
    ('trip_companions', 'trips', 'Who do you usually travel with?', 4, 'MULTIPLE'),
    ('stay_type', 'trips', 'Which kinds of accommodation do you prefer?', 5, 'MULTIPLE'),
    ('stay_amenities', 'trips', 'Which amenities must your stay have?', 6, 'MULTIPLE'),
    ('local_mobility', 'local_mobility', 'How do you like to get around a city?', 1, 'MULTIPLE'),
    ('event_distance', 'events', 'How far would you go for an event?', 2, 'SINGLE'),
    ('food_cuisine', 'food', 'What do you like to eat and drink?', 1, 'MULTIPLE'),
    ('food_dietary', 'food', 'Do you have dietary needs or restrictions?', 2, 'MULTIPLE'),
    ('safety_routes', 'safety', 'Which safety features do you want?', 1, 'MULTIPLE'),
    ('place_rating', 'safety', 'What minimum rating should recommended places have?', 2, 'SINGLE'),
    ('accessibility', 'accessibility', 'Do you have accessibility or practical needs?', 1, 'MULTIPLE'),
    ('indoor_outdoor', 'weather', 'Do you prefer indoor or outdoor activities?', 1, 'SINGLE'),
    ('travel_weather', 'weather', 'What weather do you enjoy travelling in?', 2, 'MULTIPLE');

ALTER TABLE preference_questions
    ALTER COLUMN category_id SET NOT NULL;

CREATE INDEX preference_questions_category_idx ON preference_questions(category_id);

UPDATE preference_options SET label = 'Walking & exploring' WHERE id = 'hobbies.walking';
UPDATE preference_options SET label = 'Reading & libraries' WHERE id = 'hobbies.reading';
UPDATE preference_options SET label = 'Sports & fitness' WHERE id = 'hobbies.sports';
UPDATE preference_options SET label = 'Concerts & live music' WHERE id = 'cultural_events.concerts';

INSERT INTO preference_options (id, question_id, label, display_order) VALUES
    ('trip_transport.plane', 'trip_transport', 'Plane', 1),
    ('trip_transport.train', 'trip_transport', 'Train', 2),
    ('trip_transport.bus', 'trip_transport', 'Bus', 3),

    ('trip_budget.budget', 'trip_budget', 'Budget / economy', 1),
    ('trip_budget.mid_range', 'trip_budget', 'Mid-range', 2),
    ('trip_budget.comfort', 'trip_budget', 'Comfort / upscale', 3),

    ('trip_style.city_break', 'trip_style', 'City break', 1),
    ('trip_style.nature', 'trip_style', 'Nature & hiking', 2),
    ('trip_style.beach', 'trip_style', 'Beach & coastal', 3),
    ('trip_style.mountain', 'trip_style', 'Mountain getaway', 4),
    ('trip_style.cultural', 'trip_style', 'Cultural & historical', 5),
    ('trip_style.wellness', 'trip_style', 'Wellness & spa', 6),
    ('trip_style.gastronomy', 'trip_style', 'Food & gastronomy', 7),

    ('trip_companions.solo', 'trip_companions', 'Solo', 1),
    ('trip_companions.couple', 'trip_companions', 'Couple', 2),
    ('trip_companions.friends', 'trip_companions', 'Friends / group', 3),
    ('trip_companions.family', 'trip_companions', 'Family with children', 4),

    ('stay_type.hotel', 'stay_type', 'Hotel / boutique hotel', 1),
    ('stay_type.hostel', 'stay_type', 'Hostel', 2),
    ('stay_type.apartment_hotel', 'stay_type', 'Apartment hotel', 3),
    ('stay_type.bed_and_breakfast', 'stay_type', 'Bed & breakfast / inn', 4),
    ('stay_type.resort', 'stay_type', 'Resort / spa hotel', 5),

    ('stay_amenities.free_wifi', 'stay_amenities', 'Free Wi-Fi', 1),
    ('stay_amenities.free_breakfast', 'stay_amenities', 'Free breakfast', 2),
    ('stay_amenities.free_parking', 'stay_amenities', 'Free parking', 3),
    ('stay_amenities.air_conditioned', 'stay_amenities', 'Air conditioning', 4),
    ('stay_amenities.pool', 'stay_amenities', 'Pool', 5),
    ('stay_amenities.spa_fitness', 'stay_amenities', 'Spa / fitness', 6),
    ('stay_amenities.pet_friendly', 'stay_amenities', 'Pet-friendly', 7),
    ('stay_amenities.child_friendly', 'stay_amenities', 'Child-friendly', 8),

    ('local_mobility.walking', 'local_mobility', 'Walking', 1),
    ('local_mobility.bus', 'local_mobility', 'Bus', 2),
    ('local_mobility.tram', 'local_mobility', 'Tram', 3),
    ('local_mobility.metro', 'local_mobility', 'Metro', 4),
    ('local_mobility.train', 'local_mobility', 'Local train', 5),
    ('local_mobility.cycling', 'local_mobility', 'Cycling', 6),

    ('hobbies.parks_viewpoints', 'hobbies', 'Parks & viewpoints', 9),
    ('hobbies.museums_galleries', 'hobbies', 'Museums & art galleries', 10),
    ('hobbies.historical_sites', 'hobbies', 'Historical sites & architecture', 11),
    ('hobbies.markets_shopping', 'hobbies', 'Local markets & shopping', 12),

    ('cultural_events.sports', 'cultural_events', 'Sports events', 9),

    ('event_distance.walking_distance', 'event_distance', 'Walking distance', 1),
    ('event_distance.same_city', 'event_distance', 'Anywhere in my city', 2),
    ('event_distance.nearby_cities', 'event_distance', 'Nearby cities too', 3),

    ('food_cuisine.local', 'food_cuisine', 'Local / traditional cuisine', 1),
    ('food_cuisine.casual', 'food_cuisine', 'Casual restaurants', 2),
    ('food_cuisine.fine_dining', 'food_cuisine', 'Fine dining', 3),
    ('food_cuisine.cafes', 'food_cuisine', 'Coffee shops & cafés', 4),
    ('food_cuisine.bakeries', 'food_cuisine', 'Bakeries & desserts', 5),
    ('food_cuisine.street_food', 'food_cuisine', 'Street food / fast food', 6),
    ('food_cuisine.bars', 'food_cuisine', 'Bars & pubs', 7),
    ('food_cuisine.international', 'food_cuisine', 'International cuisine', 8),

    ('food_dietary.vegetarian', 'food_dietary', 'Vegetarian', 1),
    ('food_dietary.vegan', 'food_dietary', 'Vegan', 2),
    ('food_dietary.gluten_free', 'food_dietary', 'Gluten-free', 3),
    ('food_dietary.lactose_free', 'food_dietary', 'Lactose-free', 4),
    ('food_dietary.halal', 'food_dietary', 'Halal', 5),
    ('food_dietary.nut_free', 'food_dietary', 'Nut-free', 6),
    ('food_dietary.seafood_free', 'food_dietary', 'Seafood-free', 7),

    ('safety_routes.avoid_danger_zones', 'safety_routes', 'Avoid reported danger zones when walking', 1),
    ('safety_routes.danger_zone_alerts', 'safety_routes', 'Alert me about danger zones nearby', 2),
    ('safety_routes.travel_advisories', 'safety_routes', 'Show travel advisories & nearby safety alerts', 3),

    ('place_rating.any', 'place_rating', 'Any rating', 1),
    ('place_rating.at_least_3_5', 'place_rating', '3.5+', 2),
    ('place_rating.at_least_4_0', 'place_rating', '4.0+', 3),
    ('place_rating.at_least_4_5', 'place_rating', '4.5+', 4),

    ('accessibility.wheelchair', 'accessibility', 'Wheelchair-accessible places & stays', 1),
    ('accessibility.short_walks', 'accessibility', 'Avoid long or steep walking routes', 2),
    ('accessibility.step_free_transit', 'accessibility', 'Step-free public transport', 3),
    ('accessibility.stroller', 'accessibility', 'Stroller / child-friendly venues', 4),
    ('accessibility.pets', 'accessibility', 'Pet-friendly places', 5),

    ('indoor_outdoor.outdoor', 'indoor_outdoor', 'Mostly outdoor', 1),
    ('indoor_outdoor.indoor', 'indoor_outdoor', 'Mostly indoor', 2),
    ('indoor_outdoor.balanced', 'indoor_outdoor', 'Balanced / adapt to the weather', 3),

    ('travel_weather.warm_sunny', 'travel_weather', 'Warm & sunny', 1),
    ('travel_weather.mild', 'travel_weather', 'Mild', 2),
    ('travel_weather.cool', 'travel_weather', 'Cool / crisp', 3),
    ('travel_weather.snowy', 'travel_weather', 'Snowy / winter', 4);
