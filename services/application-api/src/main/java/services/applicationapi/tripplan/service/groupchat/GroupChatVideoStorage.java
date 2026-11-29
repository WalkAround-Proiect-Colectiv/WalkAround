package services.applicationapi.tripplan.service.groupchat;

import java.util.UUID;
import services.applicationapi.tripplan.service.groupchat.GroupChatImageStorage.UploadedImage;

public interface GroupChatVideoStorage
{
    UploadedImage upload(UUID groupId, UUID messageId, byte[] mp4Bytes);
    String signedUrl(String filePath);
    void delete(String fileId);
}
