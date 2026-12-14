package services.applicationapi.placesearch.config;

import java.net.http.HttpClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import services.applicationapi.placesearch.service.FallbackPlaceSearchProvider;
import services.applicationapi.placesearch.service.NominatimPlaceSearchProvider;
import services.applicationapi.placesearch.service.PhotonPlaceSearchProvider;
import services.applicationapi.placesearch.service.PlaceSearchProvider;

@Configuration
@EnableConfigurationProperties({PlaceSearchProperties.class, PlaceSearchFallbackProperties.class})
public class PlaceSearchConfiguration {

    @Bean
    RestClient photonRestClient(PlaceSearchProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(properties.timeout())
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.timeout());
        return RestClient.builder()
                .baseUrl(properties.baseUrl().toString())
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", "WalkAround/1.0 (place search)")
                .build();
    }

    @Bean
    RestClient placeSearchFallbackRestClient(PlaceSearchFallbackProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(properties.timeout())
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.timeout());
        return RestClient.builder()
                .baseUrl(properties.baseUrl().toString())
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", properties.userAgent())
                .build();
    }

    /**
     * The provider that features receive when they inject {@link PlaceSearchProvider}: Photon first, then the
     * fallback (if enabled) when Photon fails.
     */
    @Bean
    @Primary
    PlaceSearchProvider failoverPlaceSearchProvider(PhotonPlaceSearchProvider photon,
                                                    ObjectProvider<NominatimPlaceSearchProvider> fallback) {
        return new FallbackPlaceSearchProvider(photon, fallback.getIfAvailable());
    }
}
