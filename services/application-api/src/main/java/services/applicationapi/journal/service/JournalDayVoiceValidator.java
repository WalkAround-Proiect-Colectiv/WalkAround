package services.applicationapi.journal.service;

import org.springframework.web.multipart.MultipartFile;

public interface JournalDayVoiceValidator {
    record ValidVoice(byte[] bytes, String sha256, String contentType, String extension,
                      int durationSeconds) {}

    ValidVoice validate(MultipartFile file, Integer durationSeconds);
}
