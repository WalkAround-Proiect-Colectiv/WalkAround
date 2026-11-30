package services.applicationapi.tripplan.service.groupchat;

import org.springframework.web.multipart.MultipartFile;

public interface GroupChatVideoNormalizer
{
    NormalizedVideo normalize(MultipartFile video);

    record NormalizedVideo(byte[] bytes, String sha256, int durationSeconds) {}
}
