ALTER TABLE trip_group_chat_messages
    ADD COLUMN forwarded BOOLEAN NOT NULL DEFAULT FALSE;