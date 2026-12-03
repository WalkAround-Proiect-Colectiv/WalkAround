package services.routingservice.transit.configuration;

import java.net.http.HttpClient;
import java.time.Clock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import services.routingservice.transit.provider.TransitProvider;
import services.routingservice.transit.provider.TransitousProvider;
import services.routingservice.transit.service.TransitRouteService;

@Configuration
@EnableConfigurationProperties(TransitProperties.class)
public class TransitConfiguration {

    @Bean
    TransitProvider transitProvider(TransitProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(properties.timeout()).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(properties.timeout());
        return new TransitousProvider(RestClient.builder().requestFactory(factory), properties);
    }

    @Bean
    TransitRouteService transitRouteService(TransitProvider provider, TransitProperties properties) {
        return new TransitRouteService(provider, properties, Clock.systemUTC());
    }
}
