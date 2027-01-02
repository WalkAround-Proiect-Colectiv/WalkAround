package services.applicationapi.ai.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.concurrent.Semaphore;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.ai.ollama.api.OllamaApi;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class AiConfigurationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(AiConfiguration.class);

    @Test
    void defaultsDisableAiBeansAndRegisterSharedInfrastructure() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).hasSingleBean(AiProperties.class);
            assertThat(context).hasSingleBean(Semaphore.class);
            assertThat(context).hasSingleBean(AiRecommendationCache.class);
            assertThat(context).doesNotHaveBean(ChatClient.class);
            assertThat(context).doesNotHaveBean(OllamaChatModel.class);
            assertThat(context).doesNotHaveBean(OllamaApi.class);

            AiProperties props = context.getBean(AiProperties.class);
            assertThat(props.enabled()).isFalse();
            assertThat(props.model()).isEqualTo("qwen2.5:3b");
            assertThat(props.temperature()).isEqualTo(0.0);
            assertThat(props.timeout()).isEqualTo(Duration.ofSeconds(20));
            assertThat(props.maxConcurrency()).isEqualTo(2);
            assertThat(props.maxToolRounds()).isEqualTo(4);
            assertThat(props.cacheTtl()).isEqualTo(Duration.ofHours(1));
            assertThat(props.cacheMaxEntries()).isEqualTo(1000);
            assertThat(props.maxCandidates()).isEqualTo(20);
        });
    }

    @Test
    void disabledExplicitlyDoesNotCreateOllamaOrChatClientBeans() {
        contextRunner
                .withPropertyValues("app.ai.enabled=false")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(ChatClient.class);
                    assertThat(context).doesNotHaveBean(OllamaChatModel.class);
                    assertThat(context).doesNotHaveBean(OllamaApi.class);
                });
    }

    @Test
    void enabledCreatesOllamaAndChatClientBeansWithoutConnectingToOllama() {
        contextRunner
                .withPropertyValues(
                        "app.ai.enabled=true",
                        "app.ai.base-url=http://localhost:11434",
                        "app.ai.model=qwen2.5:3b",
                        "app.ai.max-concurrency=3"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(OllamaApi.class);
                    assertThat(context).hasSingleBean(OllamaChatModel.class);
                    assertThat(context).hasSingleBean(ChatClient.class);
                    assertThat(context.getBean(Semaphore.class).availablePermits()).isEqualTo(3);
                });
    }

    @Test
    void rejectsNonPositiveTimeout() {
        contextRunner
                .withPropertyValues("app.ai.timeout=PT0S")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsZeroMaxConcurrency() {
        contextRunner
                .withPropertyValues("app.ai.max-concurrency=0")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsMaxCandidatesAboveLimit() {
        contextRunner
                .withPropertyValues("app.ai.max-candidates=51")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsNonHttpBaseUrl() {
        contextRunner
                .withPropertyValues("app.ai.base-url=ftp://localhost:11434")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsNegativeTemperature() {
        contextRunner
                .withPropertyValues("app.ai.temperature=-0.1")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsTemperatureAboveLimit() {
        contextRunner
                .withPropertyValues("app.ai.temperature=2.5")
                .run(context -> assertThat(context).hasFailed());
    }
}
