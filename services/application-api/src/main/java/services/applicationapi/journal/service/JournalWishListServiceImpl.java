package services.applicationapi.journal.service;

import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.repository.JournalWishListRepository;
import services.applicationapi.tripplan.service.cityairport.CityLocationProvider;
import services.applicationapi.tripplan.service.exceptions.CitySearchUnavailableException;
import services.applicationapi.tripplan.service.exceptions.InvalidCitySelectionException;

@Service
public class JournalWishListServiceImpl implements JournalWishListService {
    private final JournalWishListRepository cities;
    private final CityLocationProvider locations;

    public JournalWishListServiceImpl(JournalWishListRepository cities, CityLocationProvider locations) {
        this.cities = cities;
        this.locations = locations;
    }

    @Override
    @Transactional(readOnly = true)
    public List<JournalWishListRepository.City> list(UUID owner) {
        return cities.list(owner);
    }

    @Override
    public JournalWishListRepository.City add(UUID owner, String city, String countryCode) {
        if (city == null || countryCode == null || city.isBlank() || city.strip().length() > 100
                || city.codePoints().anyMatch(Character::isISOControl)
                || !countryCode.matches("[A-Za-z]{2}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a valid city and country.");
        }
        String normalizedCity = city.strip();
        String normalizedCountry = countryCode.toUpperCase(Locale.ROOT);
        var existing = cities.find(owner, normalizedCity, normalizedCountry);
        if (existing.isPresent()) return existing.get();
        try {
            var location = locations.find(normalizedCity, normalizedCountry);
            return cities.add(owner, normalizedCity, normalizedCountry, location.latitude(), location.longitude());
        } catch (InvalidCitySelectionException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a city from the suggestions.");
        } catch (CitySearchUnavailableException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "City lookup is temporarily unavailable.");
        }
    }

    @Override
    public void remove(UUID owner, UUID id) {
        if (!cities.delete(owner, id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Wish list city not found.");
        }
    }
}
