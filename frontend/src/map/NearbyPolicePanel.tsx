import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import * as Location from 'expo-location';
import { MapPin, RotateCcw, X } from 'lucide-react-native';
import { environment } from '../config/environment';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../theme/tokens';
import { Text } from '../theme/typography';
import { isInCoverage } from './config';
import { fetchNearbyPolice, policeDistance, type PoliceSearchResult, type PoliceStation } from './nearbyPolice';

type Props = {
  maxHeight: number;
  onResults(result: PoliceSearchResult | null): void;
  onSelect(station: PoliceStation): void;
  onClose(): void;
};

export default function NearbyPolicePanel({ maxHeight, onResults, onSelect, onClose }: Props) {
  const [radius, setRadius] = useState(3000);
  const [refresh, setRefresh] = useState(0);
  const [stations, setStations] = useState<PoliceStation[]>([]);
  const [loading, setLoading] = useState<string | null>('Finding your location...');
  const [error, setError] = useState<string | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  function restartSearch(nextRadius = radius) {
    activeRequest.current?.abort();
    setRadius(nextRadius);
    setRefresh(value => value + 1);
    setStations([]);
    setError(null);
    setLoading('Finding your location...');
    onResults(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = setTimeout(() => {
      controller.abort();
      setLoading(null);
      setError('Location or station lookup timed out. Check location access and your connection, then retry.');
    }, 30000);

    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (controller.signal.aborted) return;
        if (!permission.granted) {
          throw new Error('Allow foreground location in your device or browser settings, then press Refresh. The map centre is not used.');
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (controller.signal.aborted) return;
        const { longitude, latitude } = position.coords;
        if (!isInCoverage(longitude, latitude)) {
          throw new Error('Your position is outside the available Romania map coverage.');
        }
        if (!Number.isFinite(position.timestamp) || Date.now() - position.timestamp > 60000) {
          throw new Error('A current position could not be obtained. Please refresh to try again.');
        }
        setLoading('Finding police stations...');
        const origin: [number, number] = [longitude, latitude];
        const results = await fetchNearbyPolice(environment.apiBaseUrl, origin, radius, controller.signal);
        if (controller.signal.aborted) return;
        setStations(results);
        onResults({ stations: results, origin, radiusMeters: radius });
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Police stations are unavailable. Check location access and your connection.');
        }
      } finally {
        clearTimeout(timeout);
        if (!controller.signal.aborted) setLoading(null);
      }
    })();

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [radius, refresh, onResults]);

  return <View style={[styles.panel, { maxHeight }]}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>Nearby police stations</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close nearby police stations" onPress={onClose} style={styles.icon}>
        <X size={21} color={colors.ink} strokeWidth={2.2} />
      </Pressable>
    </View>
    <View style={styles.controls}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.radiusScroll}
        contentContainerStyle={styles.radii} accessibilityRole="radiogroup" accessibilityLabel="Police search radius">
        {[1000, 3000, 5000, 10000].map(value => <Pressable key={value} accessibilityRole="radio"
          accessibilityState={{ checked: radius === value }} onPress={() => { if (radius !== value) restartSearch(value); }}
          style={[styles.radius, radius === value && styles.activeRadius]}>
          <Text style={[styles.radiusText, radius === value && styles.activeRadiusText]}>{value / 1000} km</Text>
        </Pressable>)}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh police stations using current location"
        onPress={() => restartSearch()} style={styles.icon}>
        <RotateCcw size={20} color={colors.primary} strokeWidth={2.2} />
      </Pressable>
    </View>
    <ScrollView style={styles.results} keyboardShouldPersistTaps="handled">
      {loading && <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.name}>{loading}</Text></View>}
      {error && <View><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => restartSearch()} style={styles.retry}>
          <Text style={styles.action}>Retry</Text>
        </Pressable>
      </View>}
      {!loading && !error && <>
        <Text style={styles.hint}>{stations.length ? `${stations.length} recorded stations - straight-line distance` : `No police stations recorded within ${radius / 1000} km of your position. Try a larger radius.`}</Text>
        {stations.map(station => <Pressable key={station.id} accessibilityRole="button"
          accessibilityLabel={`${station.name}, ${policeDistance(station.distanceMeters)} away`}
          onPress={() => onSelect(station)} style={styles.station}>
          <MapPin size={20} color={colors.primary} />
          <Text style={styles.name}>{station.name}</Text>
          <Text style={styles.action}>{policeDistance(station.distanceMeters)}</Text>
        </Pressable>)}
      </>}
    </ScrollView>
    <Text style={styles.attribution}>(c) OpenStreetMap contributors | ODbL 1.0. Recorded data may be incomplete.</Text>
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.bg, borderRadius: radii.card, borderCurve: 'continuous', padding: 18, gap: 10, boxShadow: shadows.s2 } as ViewStyle,
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  radiusScroll: { flex: 1 },
  radii: { flexDirection: 'row', gap: 6 },
  radius: { minHeight: MIN_TOUCH, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.surface, borderRadius: radii.pill },
  radiusText: { color: colors.ink, fontWeight: '700' },
  activeRadius: { backgroundColor: colors.ink },
  activeRadiusText: { color: colors.white },
  icon: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  hint: { fontSize: 12, color: colors.ink2 },
  results: { flexShrink: 1 },
  station: { minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line },
  name: { flex: 1, color: colors.ink },
  action: { color: colors.primary, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 13 },
  retry: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  attribution: { fontSize: 10, color: colors.ink2 },
});
