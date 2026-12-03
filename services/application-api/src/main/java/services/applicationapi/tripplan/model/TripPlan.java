package services.applicationapi.tripplan.model;

import jakarta.persistence.Column;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import services.applicationapi.user.model.User;

@Entity
@Table(name = "trip_plans")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TripPlan {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id")
    private TripPlanGroup group;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id")
    private User createdByUser;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(nullable = false, length = 5)
    private String transportMode;

    @Column(length = 3)
    private String originAirport;

    @Column(nullable = false, length = 100)
    private String departureCity;

    @Column(nullable = false, length = 2)
    private String departureCountryCode;

    @Column(nullable = false, length = 100)
    private String destinationCity;

    @Column(nullable = false, length = 2)
    private String countryCode;

    @Column(nullable = false)
    private LocalDateTime departureFrom;

    @Column(nullable = false)
    private LocalDateTime departureUntil;

    @Column(nullable = false)
    private int stayingNights;

    @Column(nullable = false)
    private int adults;

    @Column(name = "is_current", nullable = false)
    private boolean current;

    @Column(nullable = false, length = 16)
    private String ticketOption;

    @Column(nullable = false, precision = 11, scale = 2)
    private BigDecimal transportBudget;

    @Column(nullable = false, precision = 11, scale = 2)
    private BigDecimal accommodationBudget;

    @ElementCollection
    @CollectionTable(name = "trip_plan_accommodation_property_types", joinColumns = @JoinColumn(name = "trip_plan_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "property_type", nullable = false, length = 32)
    private Set<AccommodationPropertyType> accommodationPropertyTypes;

    @Enumerated(EnumType.STRING)
    @Column(name = "accommodation_minimum_guest_rating", length = 16)
    private AccommodationGuestRating accommodationMinimumGuestRating;

    @ElementCollection
    @CollectionTable(name = "trip_plan_accommodation_amenities", joinColumns = @JoinColumn(name = "trip_plan_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "amenity", nullable = false, length = 32)
    private Set<AccommodationAmenity> accommodationAmenities;

    @Enumerated(EnumType.STRING)
    @Column(name = "accommodation_sort_order", nullable = false, length = 16)
    private AccommodationSortOrder accommodationSortOrder;

    @Column(nullable = false)
    private Instant createdAt;

    public TripPlan(
            User user,
            TripPlanGroup group,
            User createdByUser,
            String title,
            String description,
            String transportMode,
            String originAirport,
            String departureCity,
            String departureCountryCode,
            String destinationCity,
            String countryCode,
            LocalDateTime departureFrom,
            LocalDateTime departureUntil,
            int stayingNights,
            int adults,
            String ticketOption,
            BigDecimal transportBudget,
            BigDecimal accommodationBudget,
            Set<AccommodationPropertyType> accommodationPropertyTypes,
            AccommodationGuestRating accommodationMinimumGuestRating,
            Set<AccommodationAmenity> accommodationAmenities,
            AccommodationSortOrder accommodationSortOrder,
            boolean current
    ) {
        this.id = UUID.randomUUID();
        this.user = user;
        this.group = group;
        this.createdByUser = createdByUser;
        this.title = title;
        this.description = description;
        this.transportMode = transportMode;
        this.originAirport = originAirport;
        this.departureCity = departureCity;
        this.departureCountryCode = departureCountryCode;
        this.destinationCity = destinationCity;
        this.countryCode = countryCode;
        this.departureFrom = departureFrom;
        this.departureUntil = departureUntil;
        this.stayingNights = stayingNights;
        this.adults = adults;
        this.current = current;
        this.ticketOption = ticketOption;
        this.transportBudget = transportBudget;
        this.accommodationBudget = accommodationBudget;
        this.accommodationPropertyTypes = accommodationPropertyTypes == null
                ? new HashSet<>() : new HashSet<>(accommodationPropertyTypes);
        this.accommodationMinimumGuestRating = accommodationMinimumGuestRating;
        this.accommodationAmenities = accommodationAmenities == null
                ? new HashSet<>() : new HashSet<>(accommodationAmenities);
        this.accommodationSortOrder = accommodationSortOrder == null
                ? AccommodationSortOrder.LOWEST_PRICE : accommodationSortOrder;
        this.createdAt = Instant.now();
    }

    public void setCurrent(boolean current) {
        this.current = current;
    }
}
