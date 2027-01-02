package services.applicationapi.ai.config;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * Thread-safe bounded LRU + TTL in-memory cache for AI recommendation outcomes.
 */
public class AiRecommendationCache {

    /**
     * Composite key scoping cached recommendations to a user, task, and context.
     */
    public record CacheKey(UUID userId, String taskName, String contextKey) {

        public CacheKey {
            Objects.requireNonNull(userId, "userId must not be null");
            Objects.requireNonNull(taskName, "taskName must not be null");
            Objects.requireNonNull(contextKey, "contextKey must not be null");
        }
    }

    private record CacheEntry(Object value, Instant expiresAt) {
    }

    private final Duration ttl;
    private final Clock clock;
    private final Object lock = new Object();
    private final Map<CacheKey, CacheEntry> entries;

    public AiRecommendationCache(Duration ttl, int maxEntries) {
        this(ttl, maxEntries, Clock.systemUTC());
    }

    public AiRecommendationCache(Duration ttl, int maxEntries, Clock clock) {
        if (ttl == null || ttl.isNegative() || ttl.isZero()) {
            throw new IllegalArgumentException("ttl must be positive");
        }
        if (maxEntries < 1) {
            throw new IllegalArgumentException("maxEntries must be at least 1");
        }
        this.ttl = ttl;
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
        this.entries = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<CacheKey, CacheEntry> eldest) {
                return size() > maxEntries;
            }
        };
    }

    public Optional<Object> get(CacheKey key) {
        Objects.requireNonNull(key, "key must not be null");
        synchronized (lock) {
            CacheEntry entry = entries.get(key);
            if (entry == null) {
                return Optional.empty();
            }
            if (!clock.instant().isBefore(entry.expiresAt())) {
                entries.remove(key);
                return Optional.empty();
            }
            return Optional.of(entry.value());
        }
    }

    public void put(CacheKey key, Object value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        Instant expiresAt = clock.instant().plus(ttl);
        synchronized (lock) {
            entries.put(key, new CacheEntry(value, expiresAt));
        }
    }

    public void evictUser(UUID userId) {
        Objects.requireNonNull(userId, "userId must not be null");
        synchronized (lock) {
            entries.keySet().removeIf(k -> k.userId().equals(userId));
        }
    }

    public void evictUser(UUID userId, String taskName) {
        Objects.requireNonNull(userId, "userId must not be null");
        Objects.requireNonNull(taskName, "taskName must not be null");
        synchronized (lock) {
            entries.keySet().removeIf(k -> k.userId().equals(userId) && k.taskName().equals(taskName));
        }
    }

    public void clear() {
        synchronized (lock) {
            entries.clear();
        }
    }
}
