package services.applicationapi.tripplan.model;

import java.util.UUID;

public record GroupChatVideo(UUID messageId, String imagekitFileId, String imagekitFilePath,
                             String contentSha256, int durationSeconds) {
}