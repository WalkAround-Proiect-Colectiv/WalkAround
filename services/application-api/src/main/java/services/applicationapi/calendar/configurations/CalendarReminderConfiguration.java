package services.applicationapi.calendar.configurations;

import java.time.Clock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(CalendarReminderProperties.class)
public class CalendarReminderConfiguration {
    @Bean("calendarClock")
    Clock calendarClock() {
        return Clock.systemUTC();
    }
}
