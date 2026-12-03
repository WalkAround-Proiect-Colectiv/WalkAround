# Trip-plan persistence model

`TripPlan` maps the `trip_plans` table created by Flyway V4 and extended by V11, V14, V35, V36, V37, V38 and V39. It stores a saved-search preset with a generated UUID, exactly one owner (a user or a group), title and optional description, transport mode, optional origin airport, departure and destination city/country codes, departure interval, stay length, adult count, ticket option, separate EUR transport and accommodation budgets, optional hotel property types, minimum guest rating and amenities, accommodation sort order, and creation time. V36 moves the V35 single property type into `trip_plan_accommodation_property_types`; each plan/type pair is unique and deleting a plan cascades to its types. V37 adds the nullable `accommodation_minimum_guest_rating` column; old plans have no rating filter. V38 adds `trip_plan_accommodation_amenities` with a unique plan/amenity pair and cascading deletion. V39 adds a required `accommodation_sort_order` with `LOWEST_PRICE` as the default for existing plans. It does not contain provider offers or an accommodation check-in date.

Personal plans have a non-null user owner, so deleting that user cascades to those plans. Group plans have a non-null group owner and an optional creator reference; deleting the creator leaves the group plan, while deleting the group cascades to its plans. Departure datetimes use `LocalDateTime` to match the transport search requests' local time inputs. `createdAt` is an `Instant` stored as `TIMESTAMPTZ`. The database checks positive budgets, a valid departure interval, staying-night and adult-count ranges, ticket option and transport mode values, and that an airport exists only for Plane.

V4 requires both `departure_city` and `departure_country_code` for every saved plan. V11 retains existing rows as Plane presets and preserves their budgets. The service validates both city/country pairs before inserting a row.

V14 adds `group_id`, optional `created_by_user_id`, `adults` defaulting to 1, and `is_current`. It requires exactly one personal or group owner and at most one current plan per group through a partial unique index. Existing rows remain personal one-adult plans. Group members can save alternatives; admins choose the current shared plan.

Flyway V12 creates `trip_plan_groups`, `trip_plan_group_members`, and `trip_plan_group_pictures`. `TripPlanGroup` stores the creator, name, optional description, and creation time. `TripPlanGroupMember` has a unique group/user pair, role, and join time; the creator is inserted as `ADMIN`. `TripPlanGroupPicture` stores normalized JPEG bytes separately to keep image data out of ordinary group reads.

Flyway V13 creates `trip_plan_group_invites`. `TripPlanGroupInvite` stores a unique SHA-256 token hash, creator, expiry, optional use and revocation times, and the accepting user. The raw token is never stored. Group deletion cascades to its invites; the service makes invite use and membership insertion one transaction.

Group editing mutates the existing `TripPlanGroup` name and description and can replace or delete its separate `TripPlanGroupPicture` row. The V12 tables already support these changes, so editing needs no migration.

# Chat data

`GroupChatMessage` is the immutable row projection for stored group chat messages. V15 creates `trip_group_chat_conversations` (one row per group, allocated lazily), `trip_group_chat_messages` (UUID ID and unique per-conversation sequence), and `trip_group_chat_outbox` (one pending Kafka publication per saved message). A deleted account does not erase historical chat text; the sender ID becomes null and reads label it Former member. Deleting a group cascades to its conversation and messages.

V16 adds a `message_type` to chat messages and poll, option, and vote tables. The message row still owns the poll's question, identity, sender, and original chat sequence. Each poll has a revision and optional close time; options have stable UUIDs and display positions. Votes are unique per poll and user, and an option foreign key ensures the selected choice belongs to the poll. The outbox uses an event UUID and a separate per-conversation event sequence, allowing multiple immutable update events for one poll message.

V17 adds `IMAGE` to chat message types and permits an empty body for image-only messages. `GroupChatImage` projects a one-to-one metadata row with the ImageKit file ID/path, SHA-256 digest, and JPEG dimensions. Group deletion cascades through the chat tables; ImageKit media is separate and requires its own lifecycle cleanup.

V27 adds `VIDEO` to chat message types and creates the `trip_group_chat_videos` table, which stores the ImageKit file ID, path, content digest, and duration. V24 adds `DOCUMENT` to message types and creates `trip_group_chat_documents` for storing the file name, content type, and size.

V32 adds `LOCATION` to message types and creates the `trip_group_chat_locations` table for storing the latitude, longitude, title, and description. Location metadata is fetched alongside the main message row. Deleting a group cascades to all these tables, but cleaning up the actual video and document files from ImageKit requires a separate process.
