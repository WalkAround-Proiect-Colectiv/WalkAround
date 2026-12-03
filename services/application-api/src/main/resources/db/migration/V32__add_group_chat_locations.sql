ALTER TABLE trip_group_chat_messages DROP CONSTRAINT trip_group_chat_messages_message_type_check;
ALTER TABLE trip_group_chat_messages ADD CONSTRAINT trip_group_chat_messages_message_type_check
    CHECK (message_type IN ('TEXT', 'POLL', 'IMAGE', 'DOCUMENT', 'VIDEO', 'LOCATION'));

ALTER TABLE trip_group_chat_messages DROP CONSTRAINT trip_group_chat_messages_body_check;
ALTER TABLE trip_group_chat_messages ADD CONSTRAINT trip_group_chat_messages_body_check
    CHECK (message_type IN ('IMAGE', 'DOCUMENT', 'VIDEO', 'LOCATION') OR BTRIM(body) <> '');

CREATE TABLE trip_group_chat_locations (
    message_id UUID PRIMARY KEY REFERENCES trip_group_chat_messages(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    title VARCHAR(200),
    description VARCHAR(500)
);

CREATE INDEX trip_group_chat_locations_idx ON trip_group_chat_locations(message_id);