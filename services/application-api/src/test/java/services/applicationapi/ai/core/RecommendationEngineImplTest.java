package services.applicationapi.ai.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.api.Advisor;
import services.applicationapi.ai.config.AiProperties;
import services.applicationapi.ai.config.AiRecommendationCache;

class RecommendationEngineImplTest {

    private static final UUID USER_ID = UUID.fromString("11111111-2222-3333-4444-555555555555");
    private static final String CACHE_KEY = "cluj|2026-12-28|2026-12-30|10";

    private ChatClient chatClient;
    private ChatClient.ChatClientRequestSpec requestSpec;
    private ChatClient.CallResponseSpec callSpec;
    private MutableClock clock;
    private AiRecommendationCache cache;
    private Semaphore semaphore;
    private ExecutorService executorService;

    @BeforeEach
    void setUp() {
        chatClient = mock(ChatClient.class);
        requestSpec = mock(ChatClient.ChatClientRequestSpec.class);
        callSpec = mock(ChatClient.CallResponseSpec.class);

        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.advisors(any(Advisor[].class))).thenReturn(requestSpec);
        when(requestSpec.toolContext(anyMap())).thenReturn(requestSpec);
        when(requestSpec.tools(any(Object[].class))).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callSpec);

        clock = new MutableClock(Instant.parse("2026-12-28T10:00:00Z"));
        cache = new AiRecommendationCache(Duration.ofHours(1), 100, clock);
        semaphore = new Semaphore(2, true);
        executorService = Executors.newVirtualThreadPerTaskExecutor();
    }

    @AfterEach
    void tearDown() {
        executorService.close();
    }

    @Test
    void aiEnabledReturnsAiStrategyAndCachesResult() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class)).thenReturn(new TestResult(List.of("e2", "e1")));

        RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(outcome.strategy()).isEqualTo(Strategy.AI);
        assertThat(outcome.fallbackReason()).isNull();
        assertThat(outcome.result().ids()).containsExactly("e2", "e1");
    }

    @Test
    void secondCallWithSameKeyHitsCacheWithoutInvokingModel() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class)).thenReturn(new TestResult(List.of("e2")));

        RecommendationOutcome<TestResult> first = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        RecommendationOutcome<TestResult> second = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(first).isEqualTo(second);
        verify(chatClient, times(1)).prompt();
    }

    @Test
    void evictUserForcesFreshModelCall() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class))
                .thenReturn(new TestResult(List.of("e1")))
                .thenReturn(new TestResult(List.of("e2")));

        engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        engine.evictUser(USER_ID);
        RecommendationOutcome<TestResult> afterEvict = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(afterEvict.result().ids()).containsExactly("e2");
        verify(chatClient, times(2)).prompt();

        engine.evictUser(USER_ID, "test-task");
        engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        verify(chatClient, times(3)).prompt();
    }

    @Test
    void aiDisabledReturnsRulesFallbackWithoutTouchingModel() {
        RecommendationEngineImpl engine = engine(false, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));

        RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(outcome.strategy()).isEqualTo(Strategy.RULES);
        assertThat(outcome.fallbackReason()).isEqualTo("ai_disabled");
        assertThat(outcome.result().ids()).containsExactly("e1", "e2");
        verifyNoInteractions(chatClient);
    }

    @Test
    void modelExceptionFallsBackToRulesWithReasonAndDoesNotCache() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class))
                .thenThrow(new RuntimeException("Ollama connection refused"))
                .thenReturn(new TestResult(List.of("e2")));

        RecommendationOutcome<TestResult> first = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        assertThat(first.strategy()).isEqualTo(Strategy.RULES);
        assertThat(first.fallbackReason()).isEqualTo("ai_error");
        assertThat(first.result().ids()).containsExactly("e1", "e2");

        RecommendationOutcome<TestResult> second = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        assertThat(second.strategy()).isEqualTo(Strategy.AI);
        assertThat(second.result().ids()).containsExactly("e2");
    }

    @Test
    void nullModelResponseFallsBackToRulesWithValidationReason() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class)).thenReturn(null);

        RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(outcome.strategy()).isEqualTo(Strategy.RULES);
        assertThat(outcome.fallbackReason()).isEqualTo("validation_failed");
        assertThat(outcome.result().ids()).containsExactly("e1", "e2");
    }

    @Test
    void timeoutFallsBackToRulesAndReleasesSemaphore() {
        RecommendationEngineImpl engine = engine(true, Duration.ofMillis(100), 3, Duration.ofMinutes(1));
        CountDownLatch release = new CountDownLatch(1);
        when(callSpec.entity(TestResult.class)).thenAnswer(inv -> {
            release.await(2, TimeUnit.SECONDS);
            return new TestResult(List.of("e1"));
        });

        try {
            RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
            assertThat(outcome.strategy()).isEqualTo(Strategy.RULES);
            assertThat(outcome.fallbackReason()).isEqualTo("timeout");
            assertThat(semaphore.availablePermits()).isEqualTo(2);
        } finally {
            release.countDown();
        }
    }

    @Test
    void concurrencyLimitReachedFallsBackImmediately() {
        semaphore = new Semaphore(1, true);
        semaphore.acquireUninterruptibly();
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));

        RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(outcome.strategy()).isEqualTo(Strategy.RULES);
        assertThat(outcome.fallbackReason()).isEqualTo("concurrency_limit_reached");
        verifyNoInteractions(chatClient);
        semaphore.release();
    }

    @Test
    void validationDropsUnknownAndDuplicateIds() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class))
                .thenReturn(new TestResult(List.of("hallucinated", "e2", "e2", "e1", "fake")));

        RecommendationOutcome<TestResult> outcome = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        assertThat(outcome.strategy()).isEqualTo(Strategy.AI);
        assertThat(outcome.result().ids()).containsExactly("e2", "e1");
    }

    @Test
    void circuitCooldownSkipsModelAfterConsecutiveFailuresAndRecoversAfterCooldown() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 2, Duration.ofMinutes(1));
        when(callSpec.entity(TestResult.class))
                .thenThrow(new RuntimeException("fail-1"))
                .thenThrow(new RuntimeException("fail-2"))
                .thenReturn(new TestResult(List.of("e2")));

        assertThat(engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY).fallbackReason())
                .isEqualTo("ai_error");
        assertThat(engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY).fallbackReason())
                .isEqualTo("ai_error");

        RecommendationOutcome<TestResult> cooledDown = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        assertThat(cooledDown.strategy()).isEqualTo(Strategy.RULES);
        assertThat(cooledDown.fallbackReason()).isEqualTo("ai_cooldown");
        verify(chatClient, times(2)).prompt();

        clock.advance(Duration.ofSeconds(61));
        RecommendationOutcome<TestResult> recovered = engine.run(new TestTask(List.of()), List.of("e1", "e2"), USER_ID, CACHE_KEY);
        assertThat(recovered.strategy()).isEqualTo(Strategy.AI);
        assertThat(recovered.result().ids()).containsExactly("e2");
        verify(chatClient, times(3)).prompt();
    }

    @Test
    @SuppressWarnings("unchecked")
    void toolContextReceivesAuthenticatedUserId() {
        RecommendationEngineImpl engine = engine(true, Duration.ofSeconds(5), 3, Duration.ofMinutes(1));
        AiToolProvider toolProvider = new AiToolProvider() {};
        when(callSpec.entity(TestResult.class)).thenReturn(new TestResult(List.of("e1")));

        engine.run(new TestTask(List.of(toolProvider)), List.of("e1", "e2"), USER_ID, CACHE_KEY);

        ArgumentCaptor<Map<String, Object>> contextCaptor = ArgumentCaptor.forClass(Map.class);
        verify(requestSpec).toolContext(contextCaptor.capture());
        assertThat(contextCaptor.getValue()).containsEntry(AiToolProvider.USER_ID_CONTEXT_KEY, USER_ID);
        verify(requestSpec).tools(toolProvider);
    }

    private RecommendationEngineImpl engine(
            boolean enabled,
            Duration timeout,
            int failureThreshold,
            Duration cooldownDuration
    ) {
        AiProperties properties = new AiProperties(
                enabled,
                URI.create("http://localhost:11434"),
                "qwen2.5:3b",
                0.0,
                timeout,
                2,
                4,
                Duration.ofHours(1),
                100,
                20
        );
        return new RecommendationEngineImpl(
                properties,
                cache,
                semaphore,
                chatClient,
                clock,
                executorService,
                failureThreshold,
                cooldownDuration
        );
    }

    private record TestResult(List<String> ids) {
    }

    private static final class TestTask implements RecommendationTask<List<String>, TestResult> {

        private final List<AiToolProvider> tools;

        private TestTask(List<AiToolProvider> tools) {
            this.tools = tools;
        }

        @Override
        public String name() {
            return "test-task";
        }

        @Override
        public String systemPrompt() {
            return "system";
        }

        @Override
        public String userPrompt(List<String> context) {
            return "user";
        }

        @Override
        public List<AiToolProvider> tools() {
            return tools;
        }

        @Override
        public Class<TestResult> resultType() {
            return TestResult.class;
        }

        @Override
        public TestResult validate(TestResult rawResult, List<String> context) {
            Set<String> allowed = Set.copyOf(context);
            Set<String> uniqueValid = new LinkedHashSet<>();
            for (String id : rawResult.ids()) {
                if (allowed.contains(id)) {
                    uniqueValid.add(id);
                }
            }
            return new TestResult(List.copyOf(uniqueValid));
        }

        @Override
        public TestResult fallback(List<String> context) {
            return new TestResult(context);
        }
    }

    private static final class MutableClock extends Clock {

        private final AtomicReference<Instant> current;

        private MutableClock(Instant initial) {
            this.current = new AtomicReference<>(initial);
        }

        private void advance(Duration duration) {
            current.updateAndGet(instant -> instant.plus(duration));
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current.get();
        }
    }
}
