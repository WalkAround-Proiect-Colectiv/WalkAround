package services.applicationapi.ai.config;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.concurrent.Semaphore;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.ToolCallingAdvisor;
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.ai.ollama.api.OllamaApi;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Spring configuration for the local-AI recommendation engine.
 * <p>
 * The Ollama client, chat model, and {@link ChatClient} beans are only registered when
 * {@code app.ai.enabled=true} so the application starts with zero connection attempts
 * to Ollama when AI is disabled.
 */
@Configuration
@EnableConfigurationProperties(AiProperties.class)
public class AiConfiguration {

    @Bean("aiConcurrencySemaphore")
    Semaphore aiConcurrencySemaphore(AiProperties properties) {
        return new Semaphore(properties.maxConcurrency(), true);
    }

    @Bean
    AiRecommendationCache aiRecommendationCache(AiProperties properties) {
        return new AiRecommendationCache(properties.cacheTtl(), properties.cacheMaxEntries());
    }

    @Bean("aiOllamaApi")
    @ConditionalOnProperty(prefix = "app.ai", name = "enabled", havingValue = "true")
    OllamaApi aiOllamaApi(AiProperties properties) {
        RestClient.Builder restClientBuilder = RestClient.builder()
                .requestFactory(requestFactory(properties.timeout()));
        return OllamaApi.builder()
                .baseUrl(properties.baseUrl().toString())
                .restClientBuilder(restClientBuilder)
                .build();
    }

    @Bean("aiChatModel")
    @ConditionalOnProperty(prefix = "app.ai", name = "enabled", havingValue = "true")
    OllamaChatModel aiChatModel(OllamaApi aiOllamaApi, AiProperties properties) {
        return OllamaChatModel.builder()
                .ollamaApi(aiOllamaApi)
                .retryTemplate(new RetryTemplate(RetryPolicy.withMaxRetries(0)))
                .options(OllamaChatOptions.builder()
                        .model(properties.model())
                        .temperature(properties.temperature())
                        .build())
                .build();
    }

    @Bean("aiChatClient")
    @ConditionalOnProperty(prefix = "app.ai", name = "enabled", havingValue = "true")
    ChatClient aiChatClient(OllamaChatModel aiChatModel) {
        return ChatClient.builder(aiChatModel)
                .defaultAdvisors(ToolCallingAdvisor.builder().build())
                .build();
    }

    private static JdkClientHttpRequestFactory requestFactory(Duration timeout) {
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(timeout).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(timeout);
        return factory;
    }
}
