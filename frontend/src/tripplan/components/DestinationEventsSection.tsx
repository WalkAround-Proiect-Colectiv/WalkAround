import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import EventCard from '../../events/components/EventCard';
import {
  getEventRecommendations,
  markInterest,
  unmarkInterest,
  type EventRecommendationsResponse,
  type RecommendedEvent,
} from '../../events/api/events';
import { searchCities, type CitySuggestion } from '../api/tripPlanning';
import {
  computeTripEventDateRange,
  formatStrategyLabel,
  resolveDestinationCoordinates,
} from '../destinationEventsHelpers';

export { computeTripEventDateRange, formatStrategyLabel, resolveDestinationCoordinates };

const BLUE = '#0065EB';
const INK = '#202632';
const MUTED = '#5f6b7a';
const DEBOUNCE_MS = 500;

interface FetchState {
  signature: string;
  response: EventRecommendationsResponse | null;
  locationUnavailable: boolean;
  error: string | null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load event recommendations. Please try again.';
}

export default function DestinationEventsSection({
  active,
  destinationCity,
  fromDate,
  untilDate,
  checkInDate,
  nights,
}: {
  active: boolean;
  destinationCity: CitySuggestion;
  fromDate: string;
  untilDate: string;
  checkInDate?: string;
  nights?: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [fetchState, setFetchState] = useState<FetchState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const dateRange = computeTripEventDateRange(fromDate, untilDate, checkInDate, nights);

  const requestSignature = [
    destinationCity.lookupName,
    destinationCity.countryCode,
    destinationCity.latitude ?? '',
    destinationCity.longitude ?? '',
    dateRange.from ?? '',
    dateRange.until ?? '',
    attempt,
  ].join('|');

  const isCurrent = fetchState?.signature === requestSignature;
  const loading = active && !isCurrent;

  useEffect(() => {
    if (!active || fetchState?.signature === requestSignature) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const timer = setTimeout(() => {
      resolveDestinationCoordinates(destinationCity, searchCities)
        .then(async (coords) => {
          if (cancelled || controller.signal.aborted) return;
          if (!coords) {
            setActionError(null);
            setFetchState({
              signature: requestSignature,
              response: null,
              locationUnavailable: true,
              error: null,
            });
            return;
          }
          const result = await getEventRecommendations(coords.latitude, coords.longitude, {
            from: dateRange.from,
            until: dateRange.until,
            limit: 10,
            signal: controller.signal,
          });
          if (cancelled || controller.signal.aborted) return;
          setActionError(null);
          setFetchState({
            signature: requestSignature,
            response: result,
            locationUnavailable: false,
            error: null,
          });
        })
        .catch((err) => {
          if (
            cancelled ||
            controller.signal.aborted ||
            (err instanceof Error && err.name === 'AbortError')
          ) {
            return;
          }
          setFetchState({
            signature: requestSignature,
            response: null,
            locationUnavailable: false,
            error: errorMessage(err),
          });
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, destinationCity, dateRange.from, dateRange.until, requestSignature, fetchState?.signature]);

  if (!active) {
    return null;
  }

  function updateResponseItems(updater: (items: RecommendedEvent[]) => RecommendedEvent[]) {
    setFetchState((prev) =>
      prev?.response
        ? {
            ...prev,
            response: {
              ...prev.response,
              items: updater(prev.response.items),
            },
          }
        : prev,
    );
  }

  async function handleToggleInterest(item: RecommendedEvent) {
    if (busyKey) return;
    const nextInterested = !item.interested;
    setBusyKey(item.key);
    setActionError(null);

    updateResponseItems((items) =>
      items.map((entry) =>
        entry.key === item.key ? { ...entry, interested: nextInterested } : entry,
      ),
    );

    try {
      if (nextInterested) {
        await markInterest(item.localityKey, item.key);
      } else {
        await unmarkInterest(item.key);
      }
    } catch (err) {
      updateResponseItems((items) =>
        items.map((entry) =>
          entry.key === item.key ? { ...entry, interested: !nextInterested } : entry,
        ),
      );
      setActionError(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  }

  function handleOpen(item: RecommendedEvent) {
    router.push({
      pathname: '/events/details',
      params: { localityKey: item.localityKey, eventKey: item.key },
    });
  }

  function handleRetry() {
    setActionError(null);
    setAttempt((prev) => prev + 1);
  }

  if (loading) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.status}>
        <ActivityIndicator color={BLUE} />
        <Text style={styles.helper}>Personalizing events for you…</Text>
      </View>
    );
  }

  if (fetchState?.locationUnavailable) {
    return <Text style={styles.emptyText}>Location unavailable for this destination.</Text>;
  }

  if (fetchState?.error) {
    return (
      <View style={styles.status}>
        <Text accessibilityRole="alert" style={styles.errorText}>{fetchState.error}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleRetry}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const response = fetchState?.response;
  if (!response) {
    return null;
  }

  const hasDateFilter = Boolean(dateRange.from || dateRange.until);

  return (
    <View style={styles.container}>
      <View style={styles.metaRow}>
        <View style={styles.badge}>
          <Sparkles size={13} color={BLUE} />
          <Text style={styles.badgeText}>{formatStrategyLabel(response.strategy)}</Text>
        </View>
        {response.stale && (
          <Text style={styles.staleNote}>Showing an older cached event list.</Text>
        )}
      </View>

      {actionError && (
        <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text>
      )}

      {response.items.length === 0 ? (
        <View style={styles.status}>
          <Text style={styles.emptyText}>
            {hasDateFilter
              ? 'No upcoming events found for your selected trip dates. Try widening your dates or check nearby places.'
              : 'No upcoming events found for this destination right now.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleRetry}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {response.items.map((item) => (
            <EventCard
              key={item.key}
              event={item}
              reason={item.reason}
              busy={busyKey === item.key}
              onOpen={() => handleOpen(item)}
              onToggleInterest={() => { void handleToggleInterest(item); }}
            />
          ))}
        </View>
      )}

      {response.attribution ? (
        <Text style={styles.attribution}>{response.attribution}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  status: { gap: 11, paddingVertical: 10, alignItems: 'flex-start' },
  helper: { color: MUTED, fontSize: 13 },
  errorText: { color: '#C62828', fontSize: 13, fontWeight: '600' },
  retryButton: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#B5D1FA',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  retryText: { color: BLUE, fontSize: 13, fontWeight: '800' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EAF3FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  staleNote: { color: MUTED, fontSize: 12 },
  emptyText: { color: INK, fontSize: 14, lineHeight: 20 },
  list: { gap: 10 },
  attribution: { color: '#7A8595', fontSize: 11, lineHeight: 16, marginTop: 2 },
});
