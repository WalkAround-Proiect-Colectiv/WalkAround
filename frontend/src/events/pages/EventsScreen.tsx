import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { ArrowLeft, CalendarX, MapPin, RotateCcw } from 'lucide-react-native';
import { useSession } from '../../login/components/SessionProvider';
import EventCard, { type EventCardItem } from '../components/EventCard';
import {
  getInterests, getNearbyEvents, markInterest, unmarkInterest,
  type EventInterest, type NearbyEvents, type UpcomingEvent,
} from '../api/events';
import RoomPage from '../../theme/RoomPage';
import { Text } from '../../theme/typography';
import { Button, Card, useShell } from '../../theme/ui';
import { colors, MIN_TOUCH, radii, rooms, shadows } from '../../theme/tokens';

type Tab = 'nearby' | 'interested';
type Position = { latitude: number; longitude: number; fromMap: boolean };

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** The device position, or the map centre the user came from when location is unavailable or denied. */
async function currentPosition(mapLat?: number, mapLng?: number): Promise<Position> {
  const fallback = Number.isFinite(mapLat) && Number.isFinite(mapLng)
    ? { latitude: mapLat as number, longitude: mapLng as number, fromMap: true }
    : null;
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status === 'granted') {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return { latitude: position.coords.latitude, longitude: position.coords.longitude, fromMap: false };
    }
  } catch {
    // Fall back to the map position below.
  }
  if (fallback) return fallback;
  throw new Error('Allow location access to see events near you.');
}

function fromEvent(event: UpcomingEvent): EventCardItem {
  return event;
}

function fromInterest(interest: EventInterest): EventCardItem {
  return { ...interest, key: interest.eventKey, interested: true };
}

export default function EventsScreen() {
  const router = useRouter();
  const { desktop } = useShell();
  const { session, ready } = useSession();
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const mapLat = Number(firstParam(params.lat));
  const mapLng = Number(firstParam(params.lng));

  const [tab, setTab] = useState<Tab>('nearby');
  const [position, setPosition] = useState<Position | null>(null);
  const [nearby, setNearby] = useState<NearbyEvents | null>(null);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [loadingNearby, setLoadingNearby] = useState(true);
  const [interests, setInterests] = useState<EventInterest[] | null>(null);
  const [interestsError, setInterestsError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Bumping the attempt (retry button) reloads the nearby list.
  const [attempt, setAttempt] = useState(0);

  function retryNearby() {
    setLoadingNearby(true);
    setNearbyError(null);
    setAttempt(value => value + 1);
  }

  const loadInterests = useCallback(async () => {
    try {
      const list = await getInterests();
      setInterests(list);
      setInterestsError(null);
    } catch (error) {
      setInterestsError(message(error));
    }
  }, []);

  const signedIn = Boolean(session);

  // State changes only in promise callbacks, and a newer load ignores older responses.
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    currentPosition(mapLat, mapLng)
      .then(async where => {
        const result = await getNearbyEvents(where.latitude, where.longitude);
        if (!active) return;
        setPosition(where);
        setNearby(result);
        setNearbyError(null);
      })
      .catch(error => { if (active) setNearbyError(message(error)); })
      .finally(() => { if (active) setLoadingNearby(false); });
    return () => { active = false; };
  }, [signedIn, mapLat, mapLng, attempt]);

  // Coming back from the details screen may have changed which events are marked.
  useFocusEffect(useCallback(() => {
    if (signedIn) loadInterests();
  }, [signedIn, loadInterests]));

  const interestedKeys = new Map((interests ?? []).map(interest => [interest.eventKey, interest]));

  async function toggleInterest(item: EventCardItem, localityKey: string) {
    setBusyKey(item.key);
    setActionError(null);
    try {
      if (item.interested) {
        await unmarkInterest(item.key);
      } else {
        await markInterest(localityKey, item.key, null);
      }
      await loadInterests();
    } catch (error) {
      setActionError(message(error));
    } finally {
      setBusyKey(null);
    }
  }

  function open(localityKey: string, eventKey: string) {
    router.push({ pathname: '/events/details', params: { localityKey, eventKey } });
  }

  if (!ready) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  if (!session) return <Redirect href="/login" />;

  const nearbyItems = (nearby?.events ?? []).map(event => {
    const interest = interestedKeys.get(event.key);
    return {
      item: { ...fromEvent(event), interested: Boolean(interest), remindBeforeMinutes: interest?.remindBeforeMinutes ?? null },
      localityKey: event.localityKey,
    };
  });
  const interestedItems = (interests ?? []).map(interest => ({ item: fromInterest(interest), localityKey: interest.localityKey }));

  return (
    <RoomPage
      room="explore"
      title="Events"
      subtitle="What's on near you"
      right={<Button label="Map" kind="white" size="sm" icon={ArrowLeft} accessibilityLabel="Back to map"
                     onPress={() => (router.canGoBack() ? router.back() : router.replace('/map'))} />}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['nearby', 'interested'] as Tab[]).map(value => (
          <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }}
                     onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.tabActive]}>
            <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>
              {value === 'nearby' ? 'Nearby' : `Interested${interests?.length ? ` (${interests.length})` : ''}`}
            </Text>
          </Pressable>
        ))}
      </View>

      {actionError && <Text accessibilityRole="alert" style={styles.inlineError}>{actionError}</Text>}

      <View style={styles.content}>
        {tab === 'nearby' && (
          <>
            {nearby?.locality && (
              <View style={styles.locality}>
                <MapPin size={15} color={colors.primary} />
                <Text style={styles.localityText}>
                  {nearby.locality.name}{position?.fromMap ? ' (from the map position)' : ''}
                </Text>
              </View>
            )}
            {nearby?.stale && <Text style={styles.note}>Showing the last saved list. It could not be refreshed right now.</Text>}
            {loadingNearby && (
              <Card tint={rooms.explore.field} style={styles.state}>
                <ActivityIndicator color={colors.primary} accessibilityLabel="Loading events" />
                <Text style={styles.stateText}>Looking for events near you. The first search for a town can take a few seconds.</Text>
              </Card>
            )}
            {!loadingNearby && nearbyError && (
              <Card tint={colors.dangerBg} style={styles.state}>
                <Text accessibilityRole="alert" style={styles.stateText}>{nearbyError}</Text>
                <Button label="Try again" kind="primary" size="sm" icon={RotateCcw} onPress={retryNearby} />
              </Card>
            )}
            {!loadingNearby && !nearbyError && nearby && nearbyItems.length === 0 && (
              <Card tint={rooms.explore.field} style={styles.state}>
                <CalendarX size={32} color={rooms.explore.stamp} />
                <Text style={styles.stateTitle}>No upcoming events near you</Text>
                <Text style={styles.stateText}>Events are listed for the town you are in. Check again later.</Text>
              </Card>
            )}
            {!loadingNearby && nearbyItems.length > 0 && (
              <View style={styles.grid}>
                {nearbyItems.map(({ item, localityKey }) => (
                  <View key={item.key} style={desktop ? styles.cellDesktop : styles.cell}>
                    <EventCard event={item} busy={busyKey === item.key}
                               onOpen={() => open(localityKey, item.key)}
                               onToggleInterest={() => toggleInterest(item, localityKey)} />
                  </View>
                ))}
              </View>
            )}
            {nearby && !loadingNearby && <Text style={styles.attribution}>{nearby.attribution}</Text>}
          </>
        )}

        {tab === 'interested' && (
          <>
            {interestsError && <Text accessibilityRole="alert" style={styles.errorText}>{interestsError}</Text>}
            {interests === null && !interestsError && <ActivityIndicator color={colors.primary} />}
            {interests !== null && interestedItems.length === 0 && (
              <Card tint={rooms.explore.field} style={styles.state}>
                <CalendarX size={32} color={rooms.explore.stamp} />
                <Text style={styles.stateTitle}>No events marked yet</Text>
                <Text style={styles.stateText}>Tap the heart on an event to keep it here and set a reminder.</Text>
              </Card>
            )}
            {interestedItems.length > 0 && (
              <View style={styles.grid}>
                {interestedItems.map(({ item, localityKey }) => (
                  <View key={item.key} style={desktop ? styles.cellDesktop : styles.cell}>
                    <EventCard event={item} busy={busyKey === item.key}
                               onOpen={() => open(localityKey, item.key)}
                               onToggleInterest={() => toggleInterest(item, localityKey)} />
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </View>
    </RoomPage>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  tab: {
    minHeight: MIN_TOUCH, paddingHorizontal: 20, borderRadius: radii.pill, justifyContent: 'center',
    backgroundColor: colors.surface, boxShadow: shadows.s1,
  },
  tabActive: { backgroundColor: colors.ink },
  tabText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  tabTextActive: { color: colors.white },
  content: { gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  cell: { width: '100%' },
  cellDesktop: { width: '48.5%' },
  locality: {
    flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.primarySoft,
  },
  localityText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  note: {
    color: colors.warnInk, backgroundColor: colors.warnBg, padding: 14, borderRadius: radii.input,
    borderCurve: 'continuous', fontSize: 14,
  },
  state: { alignItems: 'center', gap: 12, paddingVertical: 36, paddingHorizontal: 20 },
  stateTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  stateText: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
  errorText: { color: colors.danger, fontSize: 15, textAlign: 'center' },
  inlineError: {
    color: colors.danger, backgroundColor: colors.dangerBg, padding: 14, borderRadius: radii.input,
    borderCurve: 'continuous', fontSize: 14, fontWeight: '600',
  },
  attribution: { color: colors.ink3, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
