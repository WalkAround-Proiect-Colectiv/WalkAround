CREATE INDEX trip_group_chat_media_idx
    ON trip_group_chat_messages (conversation_id, message_type, sequence DESC);
