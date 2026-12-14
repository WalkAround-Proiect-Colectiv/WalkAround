package services.applicationapi.journal.service;

import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.dto.JournalDay;
import services.applicationapi.journal.dto.JournalDayRequest;

public interface JournalDayService {
    List<JournalDay> list(UUID owner, UUID tripId);
    JournalDay create(UUID owner, UUID tripId, JournalDayRequest request);
    JournalDay uploadCover(UUID owner, UUID tripId, UUID dayId, MultipartFile file);
}
