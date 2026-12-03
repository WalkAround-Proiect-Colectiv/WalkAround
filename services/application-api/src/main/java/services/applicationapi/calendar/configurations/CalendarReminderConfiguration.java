package services.applicationapi.calendar.configurations;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(CalendarReminderProperties.class)
public class CalendarReminderConfiguration {
}
