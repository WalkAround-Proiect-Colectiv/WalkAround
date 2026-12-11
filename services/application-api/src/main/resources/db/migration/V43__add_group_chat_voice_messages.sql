-- Allow the new VOICE message type (voice messages have an empty body).
ALTER TABLE trip_group_chat_messages DROP CONSTRAINT trip_group_chat_messages_message_type_check;
ALTER TABLE trip_group_chat_messages ADD CONSTRAINT trip_group_chat_messages_message_type_check
    CHECK (message_type IN ('TEXT', 'POLL', 'IMAGE', 'DOCUMENT', 'VIDEO', 'LOCATION', 'VOICE'));

ALTER TABLE trip_group_chat_messages DROP CONSTRAINT trip_group_chat_messages_body_check;
ALTER TABLE trip_group_chat_messages ADD CONSTRAINT trip_group_chat_messages_body_check
    CHECK (message_type IN ('IMAGE', 'DOCUMENT', 'VIDEO', 'LOCATION', 'VOICE') OR BTRIM(body) <> '');

-- One audio file per voice message; the audio bytes are stored privately in ImageKit.
CREATE TABLE trip_group_chat_voice_messages (
    message_id       UUID PRIMARY KEY REFERENCES trip_group_chat_messages(id) ON DELETE CASCADE,
    file_id          VARCHAR(200) NOT NULL,
    file_path        VARCHAR(500) NOT NULL,
    content_sha256   CHAR(64)     NOT NULL,
    content_type     VARCHAR(30)  NOT NULL CHECK (content_type IN ('audio/mp4', 'audio/webm')),
    duration_seconds SMALLINT     NOT NULL CHECK (duration_seconds BETWEEN 1 AND 60),
    size_bytes       BIGINT       NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152)
);
