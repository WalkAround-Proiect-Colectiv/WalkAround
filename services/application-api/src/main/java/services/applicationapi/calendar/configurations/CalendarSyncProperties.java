package services.applicationapi.calendar.configurations;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.calendar.sync")
public record CalendarSyncProperties(
        @DefaultValue("calendar-changes-topic") String topic,
        @DefaultValue("3") int partitions,
        @DefaultValue("1000") long outboxPollMs,
        @DefaultValue("50") int batchSize,
        @DefaultValue("PT5S") Duration publishTimeout,
        @DefaultValue("PT1M") Duration retryMaxDelay
) {
    public CalendarSyncProperties {
        if (topic == null || topic.isBlank() || partitions < 1 || partitions > 64
                || outboxPollMs < 100 || batchSize < 1 || batchSize > 200
                || publishTimeout == null || publishTimeout.isZero() || publishTimeout.isNegative()
                || retryMaxDelay == null || retryMaxDelay.isZero() || retryMaxDelay.isNegative()) {
            throw new IllegalArgumentException("Calendar sync settings are outside their allowed ranges");
        }
    }
}
