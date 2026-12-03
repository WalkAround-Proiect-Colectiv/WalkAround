package services.applicationapi.tripplan.model;

import java.math.BigDecimal;

public enum AccommodationGuestRating {
    AT_LEAST_3_5("3.5"),
    AT_LEAST_4_0("4.0"),
    AT_LEAST_4_5("4.5");

    private final BigDecimal minimum;

    AccommodationGuestRating(String minimum) {
        this.minimum = new BigDecimal(minimum);
    }

    public BigDecimal minimum() {
        return minimum;
    }
}
