package services.applicationapi.tripplan.service.groupchat;

import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.model.GroupChatVoiceMetadata;

/**
 * Validates uploaded voice message audio files and extracts normalized metadata.
 */
public interface GroupChatVoiceValidator {

    ValidatedVoice validate(MultipartFile audio, Integer durationSeconds);

    record ValidatedVoice(byte[] bytes, String extension, String sha256, GroupChatVoiceMetadata metadata) {
    }
}
