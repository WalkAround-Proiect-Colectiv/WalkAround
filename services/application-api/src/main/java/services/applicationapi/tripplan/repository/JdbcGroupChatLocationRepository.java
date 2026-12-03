package services.applicationapi.tripplan.repository;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.tripplan.model.GroupChatLocation;

@Repository
public class JdbcGroupChatLocationRepository implements GroupChatLocationRepository
{
    private final JdbcTemplate jdbc;

    public JdbcGroupChatLocationRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<GroupChatLocation> findByMessageId(UUID messageId) {
        return jdbc.query("""
                SELECT message_id, latitude, longitude, title, description
                FROM trip_group_chat_locations WHERE message_id = ?
                """, (rs, row) -> new GroupChatLocation(
                rs.getObject("message_id", UUID.class),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getString("title"),
                rs.getString("description")
        ), messageId).stream().findFirst();
    }

    @Override
    public void insert(GroupChatLocation location) {
        jdbc.update("""
                INSERT INTO trip_group_chat_locations
                    (message_id, latitude, longitude, title, description)
                VALUES (?, ?, ?, ?, ?)
                """, location.messageId(), location.latitude(), location.longitude(),
                location.title(), location.description());
    }
}