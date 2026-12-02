package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.tripplan.model.GroupChatVideo;

@Repository
public class JdbcGroupChatVideoRepository implements GroupChatVideoRepository
{

    private final JdbcTemplate jdbc;
    public JdbcGroupChatVideoRepository(JdbcTemplate jdbc)
    {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<GroupChatVideo> findByMessageId(UUID messageId)
    {
        return jdbc.query("""
                SELECT message_id, imagekit_file_id, imagekit_file_path, content_sha256, duration_seconds
                FROM trip_group_chat_videos WHERE message_id = ?
                """, (rs, row) -> new GroupChatVideo(
                rs.getObject("message_id", UUID.class), rs.getString("imagekit_file_id"),
                rs.getString("imagekit_file_path"), rs.getString("content_sha256"),
                rs.getInt("duration_seconds")), messageId).stream().findFirst();
    }

    @Override
    public void insert(GroupChatVideo video)
    {
        jdbc.update("""
                INSERT INTO trip_group_chat_videos
                    (message_id, imagekit_file_id, imagekit_file_path, content_sha256, duration_seconds)
                VALUES (?, ?, ?, ?, ?)
                """, video.messageId(), video.imagekitFileId(), video.imagekitFilePath(),
                video.contentSha256(), video.durationSeconds());
    }
}