package services.applicationapi.journal.configuration;

import java.time.Clock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties({JournalCoverImageProperties.class, JournalImageKitProperties.class,
        JournalDayMediaProperties.class})
public class JournalConfiguration {

    @Bean("journalClock")
    Clock journalClock() {
        return Clock.systemUTC();
    }

    @Bean("journalImageKitRestClient")
    RestClient journalImageKitRestClient(JournalImageKitProperties properties) {
        var factory = new SimpleClientHttpRequestFactory();
        int timeoutMs = Math.toIntExact(properties.timeout().toMillis());
        factory.setConnectTimeout(timeoutMs);
        factory.setReadTimeout(timeoutMs);
        return RestClient.builder().requestFactory(factory).build();
    }

    @Bean("journalDayMediaRestClient")
    RestClient journalDayMediaRestClient(JournalDayMediaProperties properties) {
        var factory = new SimpleClientHttpRequestFactory();
        int timeoutMs = Math.toIntExact(properties.uploadTimeout().toMillis());
        factory.setConnectTimeout(timeoutMs);
        factory.setReadTimeout(timeoutMs);
        return RestClient.builder().requestFactory(factory).build();
    }
}
