package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.tripplan.model.GroupChatVoice;
import services.applicationapi.tripplan.model.GroupChatVoiceMetadata;

@Repository
public class JdbcGroupChatVoiceRepository implements GroupChatVoiceRepository {

    private final JdbcTemplate jdbc;

    public JdbcGroupChatVoiceRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<GroupChatVoice> findByMessageId(UUID messageId) {
        return jdbc.query("""
                SELECT message_id, file_id, file_path, content_sha256, content_type, duration_seconds, size_bytes
                FROM trip_group_chat_voice_messages
                WHERE message_id = ?
                """, (rs, row) -> new GroupChatVoice(
                rs.getObject("message_id", UUID.class),
                rs.getString("file_id"),
                rs.getString("file_path"),
                rs.getString("content_sha256"),
                new GroupChatVoiceMetadata(
                        rs.getString("content_type"),
                        rs.getInt("duration_seconds"),
                        rs.getLong("size_bytes")
                )
        ), messageId).stream().findFirst();
    }

    @Override
    public void insert(GroupChatVoice voice) {
        jdbc.update("""
                INSERT INTO trip_group_chat_voice_messages
                    (message_id, file_id, file_path, content_sha256, content_type, duration_seconds, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                voice.messageId(),
                voice.fileId(),
                voice.filePath(),
                voice.contentSha256(),
                voice.metadata().contentType(),
                voice.metadata().durationSeconds(),
                voice.metadata().sizeBytes()
        );
    }
}
