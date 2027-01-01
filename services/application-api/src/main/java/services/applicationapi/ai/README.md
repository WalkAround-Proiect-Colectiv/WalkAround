# Local AI Recommendation Engine (SCRUM-64)

Reusable, local-LLM, tool-calling recommendation engine for `services/application-api`, built on Spring AI `2.0.4` and Ollama.

> This module is intentionally separate from `services.applicationapi.recommendation` (which handles deterministic PostGIS + weather activity rules). Features such as events, restaurants, or places plug into `ai/` via typed `RecommendationTask` and `AiToolProvider` implementations.

## Architecture

```mermaid
flowchart TD
    Caller["Feature Service"] --> Engine["RecommendationEngine.run(task, context, userId, cacheKey)"]
    Engine --> Cache{"AiRecommendationCache hit?"}
    Cache -- "Yes" --> OutCached["Return cached AI outcome"]
    Cache -- "No" --> Guard{"app.ai.enabled and not in cooldown?"}
    Guard -- "No" --> Fallback["task.fallback(context) -> Strategy.RULES"]
    Guard -- "Yes" --> Sem{"Acquire Semaphore permit"}
    Sem -- "Saturated" --> Fallback
    Sem -- "Acquired" --> LLM["ChatClient + ToolCallingAdvisor + ToolRoundGuardAdvisor"]
    LLM --> Tools["Read-only AiToolProvider beans (ToolContext userId)"]
    Tools --> LLM
    LLM --> Validate["task.validate(rawResult, context)"]
    Validate -- "Valid" --> StoreAI["Cache & return Strategy.AI"]
    Validate -- "Timeout, error, or null" --> Fallback
```

- **Hybrid design:** Feature services retrieve and pre-score candidates deterministically (up to `app.ai.max-candidates`), then pass them to `RecommendationEngine`. The LLM only re-ranks and explains valid candidate IDs; `task.validate(...)` drops any unknown or duplicate IDs.
- **Fault tolerance:** Disabled AI, circuit cooldown (after 3 consecutive failures for 1 minute), semaphore saturation, timeouts, or validation errors all fall back to `task.fallback(context)` with `Strategy.RULES` and a machine-readable `fallbackReason`. `RULES` outcomes are **not** cached so recovery is immediate once Ollama is healthy.

## Package & Class Map

| Concern | Location | Main responsibility |
| --- | --- | --- |
| Configuration | [`config/AiProperties`](config/AiProperties.java) | Binds and validates `app.ai.*` settings. |
| Spring wiring | [`config/AiConfiguration`](config/AiConfiguration.java) | Registers `aiConcurrencySemaphore` and `AiRecommendationCache`; creates `OllamaApi`, `OllamaChatModel` (with `RetryPolicy.withMaxRetries(0)`), and `ChatClient` only when `app.ai.enabled=true`. |
| In-memory cache | [`config/AiRecommendationCache`](config/AiRecommendationCache.java) | Thread-safe bounded LRU + TTL cache keyed by `(userId, taskName, contextKey)` with per-user eviction. |
| Engine API & impl | [`core/RecommendationEngine`](core/RecommendationEngine.java), [`core/RecommendationEngineImpl`](core/RecommendationEngineImpl.java) | Orchestrates caching, cooldown, concurrency `Semaphore`, virtual-thread timeout, tool-round cap, validation, and `RULES` fallback. |
| Cache invalidation | [`core/AiCacheInvalidationListener`](core/AiCacheInvalidationListener.java) | `@TransactionalEventListener(AFTER_COMMIT)` listener for `UserPreferencesUpdatedEvent` that evicts all cached AI recommendation tasks for that user. |
| Task contract | [`core/RecommendationTask`](core/RecommendationTask.java), [`core/RecommendationOutcome`](core/RecommendationOutcome.java), [`core/Strategy`](core/Strategy.java) | Typed task interface, outcome record, and `AI` / `RULES` enum. |
| Tool contract | [`core/AiToolProvider`](core/AiToolProvider.java) | Marker interface with `requireUserId(ToolContext)` for owner-scoped `@Tool` beans. |
| Shared tools | [`tools/UserContextTools`](tools/UserContextTools.java) | Exposes `@Tool getUserPreferences(categoryId?)` backed by `PreferencesService`. |
| Internal exceptions | [`exceptions/AiUnavailableException`](exceptions/AiUnavailableException.java), [`exceptions/AiValidationException`](exceptions/AiValidationException.java) | Caught inside `RecommendationEngineImpl` to trigger `RULES` fallback. |
| Prompt templates | `src/main/resources/ai/prompts/*.st` | Versioned classpath prompt templates for tasks. |

## Configuration

All `app.ai.*` properties are bound in `src/main/resources/application.yaml` and documented in `services/application-api/.env.example`:

| Property | Env Variable | Default | Constraint / Notes |
| --- | --- | --- | --- |
| `app.ai.enabled` | `AI_ENABLED` | `false` | When `false`, `ChatClient` is not created and zero connections to Ollama are made. |
| `app.ai.base-url` | `OLLAMA_BASE_URL` | `http://localhost:11434` | Must use `http` or `https`. |
| `app.ai.model` | `AI_MODEL` | `qwen2.5:3b` | Must not be blank. |
| `app.ai.temperature` | `AI_TEMPERATURE` | `0.0` | Between `0.0` and `2.0`. |
| `app.ai.timeout` | `AI_TIMEOUT` | `PT20S` | Must be positive. |
| `app.ai.max-concurrency` | `AI_MAX_CONCURRENCY` | `2` | At least `1`. |
| `app.ai.max-tool-rounds` | `AI_MAX_TOOL_ROUNDS` | `4` | At least `1`; enforced by `ToolRoundGuardAdvisor`. |
| `app.ai.cache-ttl` | `AI_CACHE_TTL` | `PT1H` | Must be positive. |
| `app.ai.cache-max-entries` | `AI_CACHE_MAX_ENTRIES` | `1000` | At least `1`. |
| `app.ai.max-candidates` | `AI_MAX_CANDIDATES` | `20` | Between `1` and `50`. |

Spring AI auto-configuration guards in `application.yaml`:
- `spring.ai.model.chat: none` and `spring.ai.model.embedding: none` prevent Spring AI's Ollama auto-configurations from creating default clients at startup; `AiConfiguration` registers `aiOllamaApi`, `aiChatModel`, and `aiChatClient` only when `app.ai.enabled=true`.
- `spring.ai.ollama.init.pull-model-strategy: never` ensures the backend never blocks startup downloading models.

## Local Ollama Setup

By default (`AI_ENABLED=false`), the backend runs without Ollama. To enable local AI inference:

1. Start the optional `ai` Docker Compose profile from the repository root (pulls `AI_MODEL` automatically via `ollama-pull`):
   ```sh
   docker compose --profile ai up -d
   ```
   Compose variables (`OLLAMA_HOST_PORT`, `OLLAMA_CONTAINER_PORT`, `OLLAMA_MEMORY_LIMIT`, `OLLAMA_CPU_LIMIT`, `AI_MODEL`) are documented in root `.env.example`. Ollama binds to `127.0.0.1` only.
   For hosts with an NVIDIA GPU, combine `docker-compose.gpu.yaml` via `COMPOSE_PATH_SEPARATOR=:` and `COMPOSE_FILE=docker-compose.yaml:docker-compose.gpu.yaml` in root `.env`; this attaches the GPU, sets `OLLAMA_KEEP_ALIVE=30m` with an 8 GiB memory limit (`OLLAMA_GPU_MEMORY_LIMIT`), and pre-warms the model into VRAM during `ollama-pull`.
2. Set `AI_ENABLED=true` in `services/application-api/.env` and start `application-api`.
   On CPU-only hosts (without an NVIDIA GPU), `qwen2.5:3b` may exceed the default 20-second timeout during tool-calling rounds; raise `AI_TIMEOUT` (e.g., `PT90S`) or switch `AI_MODEL` to a smaller model such as `qwen2.5:1.5b`.

## Security & Prompt-Injection Rules

- **Owner scoping:** `userId` is **never** accepted as a `@Tool` parameter. `RecommendationEngineImpl` passes it exclusively through `ToolContext` (`AiToolProvider.USER_ID_CONTEXT_KEY`), and tools must extract it via `AiToolProvider.requireUserId(toolContext)`.
- **Read-only tools:** All `AiToolProvider` `@Tool` methods must be strictly read-only.
- **Untrusted candidate text:** Titles, descriptions, and venue names from external sources must be truncated and delimited in prompts, and `RecommendationTask.validate(...)` must verify that every returned ID belongs to the input candidate set.
- **Log hygiene:** `RecommendationEngineImpl` logs task name, strategy, cache status, latency, and invoked tool names at `INFO` — never prompt contents or personal data.

## Adding a New Recommendation Feature

1. **Pre-score candidates** in your feature service and cap the list at `AiProperties.maxCandidates()`.
2. **Add feature tools** (optional) implementing `AiToolProvider` with read-only `@Tool` methods that call `AiToolProvider.requireUserId(toolContext)`, and reuse `UserContextTools` for profile preferences.
3. **Add a prompt template** under `src/main/resources/ai/prompts/<feature>-v1.st`.
4. **Implement `RecommendationTask<C, R>`** with structured output record `R`, `validate(raw, context)` checking candidate IDs, and `fallback(context)` returning deterministic rule results.
5. **Call `RecommendationEngine.run(task, context, userId, cacheKey)`** and call `evictUser(userId, taskName)` when underlying user signals change.

## Testing

All AI module unit tests mock `ChatClient` and `PreferencesService` and run with zero dependency on Docker or Ollama:

```sh
cd services/application-api
./mvnw test -o -Dtest="services.applicationapi.ai.**"
```
