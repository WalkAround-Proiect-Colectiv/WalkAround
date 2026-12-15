package services.applicationapi.journal.service;

import java.util.UUID;

public interface JournalDayMediaStorage {
    record StoredFile(String fileId, String filePath) {}

    StoredFile uploadImage(UUID owner, UUID tripId, byte[] jpeg);
    StoredFile uploadVideo(UUID owner, UUID tripId, UUID mediaId, byte[] mp4);
    StoredFile uploadVoice(UUID owner, UUID tripId, UUID mediaId, byte[] audio,
                           String extension, String contentType);
    String url(String filePath);
    String thumbnailUrl(String filePath);
    void delete(String fileId);
}
