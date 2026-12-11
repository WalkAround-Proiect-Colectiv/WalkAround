package services.applicationapi.tripplan.service.groupchat;

import java.util.UUID;

/**
 * Stores and serves private voice message audio files for group chat.
 */
public interface GroupChatVoiceStorage {

    StoredVoice upload(UUID groupId, UUID messageId, byte[] data, String extension, String contentType);

    String signedUrl(String filePath);

    void delete(StoredVoice voice);

    record StoredVoice(String fileId, String filePath) {
    }
}
