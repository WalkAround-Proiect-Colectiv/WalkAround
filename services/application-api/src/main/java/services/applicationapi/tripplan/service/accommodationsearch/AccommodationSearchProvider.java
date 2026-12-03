package services.applicationapi.tripplan.service.accommodationsearch;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import services.applicationapi.tripplan.model.AccommodationAmenity;
import services.applicationapi.tripplan.model.AccommodationGuestRating;
import services.applicationapi.tripplan.model.AccommodationPropertyType;
import services.applicationapi.tripplan.model.AccommodationSortOrder;

public interface AccommodationSearchProvider {

    List<AccommodationOffer> search(String destination, LocalDate checkInDate,
                                    LocalDate checkOutDate, int adults, Set<AccommodationPropertyType> propertyTypes,
                                    AccommodationGuestRating minimumGuestRating,
                                    Set<AccommodationAmenity> amenities, AccommodationSortOrder sortOrder);

    AccommodationDetails details(String propertyToken, LocalDate checkInDate,
                                  LocalDate checkOutDate, int adults);

    record AccommodationOffer(
            String name,
            String propertyType,
            BigDecimal totalPrice,
            String propertyWebsiteUrl,
            String propertyToken
    ) {
    }

    record AccommodationDetails(
            BigDecimal totalPrice,
            String description,
            String address,
            BigDecimal overallRating,
            Integer reviews,
            List<String> amenities,
            List<String> roomTypes,
            List<BookingOption> bookingOptions
    ) {
    }

    record BookingOption(
            String source,
            BigDecimal totalPrice,
            String bookingUrl
    ) {
    }
}
