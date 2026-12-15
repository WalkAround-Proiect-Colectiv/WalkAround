package services.applicationapi.journal.service;

import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.dto.JournalDayMedia;

public interface JournalDayMediaService {
    List<JournalDayMedia> list(UUID owner, UUID tripId, UUID dayId);
    JournalDayMedia get(UUID owner, UUID tripId, UUID dayId, UUID mediaId);
    JournalDayMedia upload(UUID owner, UUID tripId, UUID dayId, UUID mediaId, String kind,
                           MultipartFile file, Integer durationSeconds);
    void delete(UUID owner, UUID tripId, UUID dayId, UUID mediaId);
}
