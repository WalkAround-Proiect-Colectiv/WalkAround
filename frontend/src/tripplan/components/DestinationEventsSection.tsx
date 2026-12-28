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
  type RecommendationStrategy,
  type RecommendedEvent,
} from '../../events/api/events';
import { searchCities, type CitySuggestion } from '../api/tripPlanning';

const BLUE = '#0065EB';
const INK = '#202632';
const MUTED = '#5f6b7a';

export async function resolveDestinationCoordinates(
  city: CitySuggestion,
  lookupCities: (query: string) => Promise<CitySuggestion[]> = searchCities,
): Promise<{ latitude: number; longitude: number } | null> {
  if (city.latitude != null && city.longitude != null) {
    return { latitude: city.latitude, longitude: city.longitude };
  }
  const query = (city.lookupName || city.name).trim();
  if (!query) {
    return null;
  }
  const suggestions = await lookupCities(query);
  const country = city.countryCode.trim().toLowerCase();
  const match = suggestions.find(
    (item) =>
      item.latitude != null &&
      item.longitude != null &&
      item.countryCode.trim().toLowerCase() === country,
  );
  if (!match || match.latitude == null || match.longitude == null) {
    return null;
  }
  return { latitude: match.latitude, longitude: match.longitude };
}

export function formatStrategyLabel(strategy: RecommendationStrategy): string {
  return strategy === 'AI' ? 'Personalized' : 'Based on your preferences';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load event recommendations. Please try again.';
}

export default function DestinationEventsSection({
  active,
  destinationCity,
  fromDate,
  untilDate,
}: {
  active: boolean;
  destinationCity: CitySuggestion;
  fromDate: string;
  untilDate: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [loadedSignature, setLoadedSignature] = useState<string | null>(null);
  const [locationUnavailable, setLocationUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<EventRecommendationsResponse | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const requestSignature = [
    destinationCity.lookupName,
    destinationCity.countryCode,
    destinationCity.latitude ?? '',
    destinationCity.longitude ?? '',
    fromDate,
    untilDate,
    attempt,
  ].join('|');

  const loading = active && loadedSignature !== requestSignature && !error;

  useEffect(() => {
    if (!active || loadedSignature === requestSignature) {
      return;
    }

    let cancelled = false;
    const hasValidRange = !fromDate || !untilDate || fromDate <= untilDate;

    resolveDestinationCoordinates(destinationCity)
      .then(async (coords) => {
        if (cancelled) return;
        if (!coords) {
          setLocationUnavailable(true);
          setResponse(null);
          setActionError(null);
          setError(null);
          setLoadedSignature(requestSignature);
          return;
        }
        const result = await getEventRecommendations(coords.latitude, coords.longitude, {
          from: hasValidRange && fromDate ? fromDate : undefined,
          until: hasValidRange && untilDate ? untilDate : undefined,
          limit: 10,
        });
        if (cancelled) return;
        setLocationUnavailable(false);
        setResponse(result);
        setActionError(null);
        setError(null);
        setLoadedSignature(requestSignature);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, [active, destinationCity, fromDate, untilDate, requestSignature, loadedSignature]);

  if (!active) {
    return null;
  }

  async function handleToggleInterest(item: RecommendedEvent) {
    if (busyKey) return;
    const nextInterested = !item.interested;
    setBusyKey(item.key);
    setActionError(null);

    setResponse((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((entry) =>
              entry.key === item.key ? { ...entry, interested: nextInterested } : entry,
            ),
          }
        : prev,
    );

    try {
      if (nextInterested) {
        await markInterest(item.localityKey, item.key);
      } else {
        await unmarkInterest(item.key);
      }
    } catch (err) {
      setResponse((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((entry) =>
                entry.key === item.key ? { ...entry, interested: !nextInterested } : entry,
              ),
            }
          : prev,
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

  if (loading) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.status}>
        <ActivityIndicator color={BLUE} />
        <Text style={styles.helper}>Personalizing events for you…</Text>
      </View>
    );
  }

  if (locationUnavailable) {
    return <Text style={styles.emptyText}>Location unavailable for this destination.</Text>;
  }

  if (error) {
    return (
      <View style={styles.status}>
        <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError(null);
            setAttempt((prev) => prev + 1);
          }}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!response) {
    return null;
  }

  const hasDateFilter = Boolean(fromDate || untilDate);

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
        <Text style={styles.emptyText}>
          {hasDateFilter
            ? 'No upcoming events found for your selected trip dates. Try widening your dates or check nearby places.'
            : 'No upcoming events found for this destination right now.'}
        </Text>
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
