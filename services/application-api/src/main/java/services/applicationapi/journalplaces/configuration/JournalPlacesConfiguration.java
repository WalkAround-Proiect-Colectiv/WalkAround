package services.applicationapi.journalplaces.configuration;

import java.net.http.HttpClient;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(JournalPlacesProperties.class)
public class JournalPlacesConfiguration {

    /** HTTP client for Photon, used only by the places section of journal trips. */
    @Bean
    RestClient journalPlacesRestClient(JournalPlacesProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(properties.timeout()).build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.timeout());
        return RestClient.builder()
                .baseUrl(properties.photonUrl().toString())
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", "WalkAround/1.0 (journal places)")
                .build();
    }
}
