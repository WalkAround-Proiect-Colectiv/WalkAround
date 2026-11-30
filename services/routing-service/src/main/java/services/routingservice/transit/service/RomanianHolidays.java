package services.routingservice.transit.service;

import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Set;

/** Legal public holidays in Romania, when operators often run a different timetable. */
final class RomanianHolidays {

    private static final Set<MonthDay> FIXED = Set.of(
            MonthDay.of(1, 1), MonthDay.of(1, 2), MonthDay.of(1, 6), MonthDay.of(1, 7), MonthDay.of(1, 24),
            MonthDay.of(5, 1), MonthDay.of(6, 1), MonthDay.of(8, 15), MonthDay.of(11, 30),
            MonthDay.of(12, 1), MonthDay.of(12, 25), MonthDay.of(12, 26));

    private RomanianHolidays() {}

    static boolean isHoliday(LocalDate date) {
        LocalDate easter = orthodoxEaster(date.getYear());
        return FIXED.contains(MonthDay.from(date))
                || date.equals(easter.minusDays(2)) || date.equals(easter) || date.equals(easter.plusDays(1))
                || date.equals(easter.plusDays(49)) || date.equals(easter.plusDays(50));
    }

    /** Meeus' Julian algorithm, moved 13 days to the Gregorian calendar (valid 1900-2099). */
    static LocalDate orthodoxEaster(int year) {
        int d = (19 * (year % 19) + 15) % 30;
        int e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
        int f = d + e + 114;
        return LocalDate.of(year, f / 31, f % 31 + 1).plusDays(13);
    }
}
