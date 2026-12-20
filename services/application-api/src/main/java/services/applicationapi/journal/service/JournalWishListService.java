package services.applicationapi.journal.service;

import java.util.List;
import java.util.UUID;
import services.applicationapi.journal.repository.JournalWishListRepository;

public interface JournalWishListService {
    List<JournalWishListRepository.City> list(UUID owner);
    JournalWishListRepository.City add(UUID owner, String city, String countryCode);
    void remove(UUID owner, UUID id);
}
