package services.applicationapi.journal.service;

import org.springframework.web.multipart.MultipartFile;

public interface JournalDayVideoValidator {
    record ValidVideo(byte[] bytes, String sha256, int durationSeconds) {}

    ValidVideo validate(MultipartFile file);
}
