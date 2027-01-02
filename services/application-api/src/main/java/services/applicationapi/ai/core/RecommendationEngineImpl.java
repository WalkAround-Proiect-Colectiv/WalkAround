package services.applicationapi.ai.core;

import jakarta.annotation.PreDestroy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ChatClientRequest;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.client.advisor.ToolCallingAdvisor;
import org.springframework.ai.chat.client.advisor.api.CallAdvisor;
import org.springframework.ai.chat.client.advisor.api.CallAdvisorChain;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import services.applicationapi.ai.config.AiProperties;
import services.applicationapi.ai.config.AiRecommendationCache;
import services.applicationapi.ai.config.AiRecommendationCache.CacheKey;
import services.applicationapi.ai.exceptions.AiUnavailableException;
import services.applicationapi.ai.exceptions.AiValidationException;

/**
 * Default {@link RecommendationEngine} implementation backed by Spring AI {@link ChatClient}.
 */
@Service
public class RecommendationEngineImpl implements RecommendationEngine {

    private static final Logger log = LoggerFactory.getLogger(RecommendationEngineImpl.class);
    private static final int DEFAULT_FAILURE_THRESHOLD = 3;
    private static final Duration DEFAULT_COOLDOWN_DURATION = Duration.ofMinutes(1);

    private final AiProperties properties;
    private final AiRecommendationCache cache;
    private final Semaphore concurrencySemaphore;
    private final ChatClient chatClient;
    private final Clock clock;
    private final ExecutorService executorService;
    private final boolean ownsExecutor;
    private final int failureThreshold;
    private final Duration cooldownDuration;

    private final Object circuitLock = new Object();
    private int consecutiveFailures = 0;
    private Instant cooldownUntil;

    @Autowired
    public RecommendationEngineImpl(
            AiProperties properties,
            AiRecommendationCache cache,
            @Qualifier("aiConcurrencySemaphore") Semaphore concurrencySemaphore,
            ObjectProvider<ChatClient> chatClientProvider
    ) {
        this(
                properties,
                cache,
                concurrencySemaphore,
                chatClientProvider.getIfAvailable(),
                Clock.systemUTC(),
                Executors.newVirtualThreadPerTaskExecutor(),
                true,
                DEFAULT_FAILURE_THRESHOLD,
                DEFAULT_COOLDOWN_DURATION
        );
    }

    RecommendationEngineImpl(
            AiProperties properties,
            AiRecommendationCache cache,
            Semaphore concurrencySemaphore,
            ChatClient chatClient,
            Clock clock,
            ExecutorService executorService,
            int failureThreshold,
            Duration cooldownDuration
    ) {
        this(
                properties,
                cache,
                concurrencySemaphore,
                chatClient,
                clock,
                executorService,
                false,
                failureThreshold,
                cooldownDuration
        );
    }

    private RecommendationEngineImpl(
            AiProperties properties,
            AiRecommendationCache cache,
            Semaphore concurrencySemaphore,
            ChatClient chatClient,
            Clock clock,
            ExecutorService executorService,
            boolean ownsExecutor,
            int failureThreshold,
            Duration cooldownDuration
    ) {
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.cache = Objects.requireNonNull(cache, "cache must not be null");
        this.concurrencySemaphore = Objects.requireNonNull(concurrencySemaphore, "concurrencySemaphore must not be null");
        this.chatClient = chatClient;
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
        this.executorService = Objects.requireNonNull(executorService, "executorService must not be null");
        this.ownsExecutor = ownsExecutor;
        this.failureThreshold = Math.max(1, failureThreshold);
        this.cooldownDuration = Objects.requireNonNull(cooldownDuration, "cooldownDuration must not be null");
    }

    @PreDestroy
    void shutdownExecutor() {
        if (ownsExecutor) {
            executorService.close();
        }
    }

    @Override
    @SuppressWarnings("unchecked")
    public <C, R> RecommendationOutcome<R> run(
            RecommendationTask<C, R> task,
            C context,
            UUID userId,
            String cacheKey
    ) {
        Objects.requireNonNull(task, "task must not be null");
        Objects.requireNonNull(userId, "userId must not be null");
        Objects.requireNonNull(cacheKey, "cacheKey must not be null");

        long startNanos = System.nanoTime();
        String taskName = task.name();
        CacheKey key = new CacheKey(userId, taskName, cacheKey);

        Optional<Object> cached = cache.get(key);
        if (cached.isPresent()) {
            long latencyMs = elapsedMs(startNanos);
            log.info("AI recommendation task={} strategy={} cached=true latencyMs={}",
                    taskName, Strategy.AI, latencyMs);
            return (RecommendationOutcome<R>) cached.get();
        }

        if (!properties.enabled() || chatClient == null) {
            return fallbackOutcome(task, context, "ai_disabled", startNanos, List.of());
        }

        if (isCooldownActive()) {
            return fallbackOutcome(task, context, "ai_cooldown", startNanos, List.of());
        }

        if (!concurrencySemaphore.tryAcquire()) {
            return fallbackOutcome(task, context, "concurrency_limit_reached", startNanos, List.of());
        }

        List<String> invokedTools = Collections.synchronizedList(new ArrayList<>());
        try {
            Future<R> future = executorService.submit(() -> executeAiCall(task, context, userId, invokedTools));
            try {
                R validated = future.get(properties.timeout().toMillis(), TimeUnit.MILLISECONDS);
                resetFailures();
                RecommendationOutcome<R> outcome = RecommendationOutcome.ai(validated);
                cache.put(key, outcome);
                long latencyMs = elapsedMs(startNanos);
                log.info("AI recommendation task={} strategy={} cached=false latencyMs={} toolCalls={}",
                        taskName, Strategy.AI, latencyMs, invokedTools);
                return outcome;
            } catch (TimeoutException ex) {
                future.cancel(true);
                recordFailure();
                return fallbackOutcome(task, context, "timeout", startNanos, invokedTools);
            } catch (InterruptedException ex) {
                future.cancel(true);
                Thread.currentThread().interrupt();
                return fallbackOutcome(task, context, "interrupted", startNanos, invokedTools);
            } catch (ExecutionException ex) {
                Throwable cause = ex.getCause() != null ? ex.getCause() : ex;
                recordFailure();
                String reason = classifyFailureReason(cause);
                log.warn("AI recommendation task={} failed with reason={} message={}",
                        taskName, reason, cause.getMessage());
                return fallbackOutcome(task, context, reason, startNanos, invokedTools);
            }
        } catch (RuntimeException ex) {
            recordFailure();
            String reason = classifyFailureReason(ex);
            log.warn("AI recommendation task={} failed with reason={} message={}",
                    taskName, reason, ex.getMessage());
            return fallbackOutcome(task, context, reason, startNanos, invokedTools);
        } finally {
            concurrencySemaphore.release();
        }
    }

    @Override
    public void evictUser(UUID userId) {
        cache.evictUser(userId);
    }

    @Override
    public void evictUser(UUID userId, String taskName) {
        cache.evictUser(userId, taskName);
    }

    private <C, R> R executeAiCall(
            RecommendationTask<C, R> task,
            C context,
            UUID userId,
            List<String> invokedTools
    ) {
        CallAdvisor roundGuardAdvisor = new ToolRoundGuardAdvisor(properties.maxToolRounds(), invokedTools);

        ChatClient.ChatClientRequestSpec request = chatClient.prompt()
                .system(task.systemPrompt())
                .user(task.userPrompt(context))
                .advisors(roundGuardAdvisor)
                .toolContext(Map.of(AiToolProvider.USER_ID_CONTEXT_KEY, userId));

        List<AiToolProvider> tools = task.tools();
        if (tools != null && !tools.isEmpty()) {
            request = request.tools(tools.toArray());
        }

        R rawResult = request.call().entity(task.resultType());
        if (rawResult == null) {
            throw new AiValidationException("Model returned null structured output");
        }
        R validated = task.validate(rawResult, context);
        if (validated == null) {
            throw new AiValidationException("Task validation returned null");
        }
        return validated;
    }

    private <C, R> RecommendationOutcome<R> fallbackOutcome(
            RecommendationTask<C, R> task,
            C context,
            String reason,
            long startNanos,
            List<String> invokedTools
    ) {
        R fallbackResult = task.fallback(context);
        long latencyMs = elapsedMs(startNanos);
        log.info("AI recommendation task={} strategy={} fallbackReason={} latencyMs={} toolCalls={}",
                task.name(), Strategy.RULES, reason, latencyMs, invokedTools);
        return RecommendationOutcome.rules(fallbackResult, reason);
    }

    private static String classifyFailureReason(Throwable cause) {
        if (cause instanceof AiValidationException) {
            return "validation_failed";
        }
        if (cause instanceof AiUnavailableException) {
            return "ai_unavailable";
        }
        return "ai_error";
    }

    private boolean isCooldownActive() {
        synchronized (circuitLock) {
            return cooldownUntil != null && clock.instant().isBefore(cooldownUntil);
        }
    }

    private void recordFailure() {
        synchronized (circuitLock) {
            consecutiveFailures++;
            if (consecutiveFailures >= failureThreshold) {
                cooldownUntil = clock.instant().plus(cooldownDuration);
            }
        }
    }

    private void resetFailures() {
        synchronized (circuitLock) {
            consecutiveFailures = 0;
            cooldownUntil = null;
        }
    }

    private static long elapsedMs(long startNanos) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startNanos);
    }

    /**
     * Advisor executing inside the {@link ToolCallingAdvisor} loop to cap tool-calling rounds
     * and record invoked tool names for observability.
     */
    private static final class ToolRoundGuardAdvisor implements CallAdvisor {

        private final int maxToolRounds;
        private final List<String> invokedTools;
        private final AtomicInteger modelCalls = new AtomicInteger(0);

        private ToolRoundGuardAdvisor(int maxToolRounds, List<String> invokedTools) {
            this.maxToolRounds = maxToolRounds;
            this.invokedTools = invokedTools;
        }

        @Override
        public String getName() {
            return "AiToolRoundGuardAdvisor";
        }

        @Override
        public int getOrder() {
            return ToolCallingAdvisor.DEFAULT_ORDER + 100;
        }

        @Override
        public ChatClientResponse adviseCall(ChatClientRequest chatClientRequest, CallAdvisorChain callAdvisorChain) {
            int callNumber = modelCalls.incrementAndGet();
            if (callNumber > maxToolRounds + 1) {
                throw new AiUnavailableException("Exceeded max tool-calling rounds (" + maxToolRounds + ")");
            }
            ChatClientResponse response = callAdvisorChain.nextCall(chatClientRequest);
            recordToolCalls(response);
            return response;
        }

        private void recordToolCalls(ChatClientResponse response) {
            if (response == null) {
                return;
            }
            ChatResponse chatResponse = response.chatResponse();
            if (chatResponse == null) {
                return;
            }
            Generation generation = chatResponse.getResult();
            if (generation == null || generation.getOutput() == null) {
                return;
            }
            List<AssistantMessage.ToolCall> toolCalls = generation.getOutput().getToolCalls();
            if (toolCalls == null) {
                return;
            }
            for (AssistantMessage.ToolCall toolCall : toolCalls) {
                if (toolCall.name() != null) {
                    invokedTools.add(toolCall.name());
                }
            }
        }
    }
}
