import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Map as MapIcon, MapPin, Plus, RefreshCw, Search, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { mapRedirectState } from '../map/MapScreen';
import { placesError, type JournalPlace, type PlaceSuggestion } from './api';
import { journalPlacesApi } from './client';
import { mapTarget, MIN_SEARCH_LENGTH, PLACES_COUNTRY, placeSummary } from './places';

const BLUE = '#0065EB';
const INK = '#202632';
const MUTED = '#637084';
const SEARCH_DELAY_MS = 400;

/** The places a user wants to visit during one journal trip. Loads its own data; works for the trip's owner only. */
export default function JournalPlacesSection({ tripId, countryCode }: { tripId: string; countryCode: string }) {
  const router = useRouter();
  const canAdd = countryCode.toUpperCase() === PLACES_COUNTRY;
  const [places, setPlaces] = useState<JournalPlace[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    journalPlacesApi.list(tripId)
      .then(found => { if (alive.current) { setPlaces(found); setError(null); } })
      .catch(failure => { if (alive.current) setError(placesError(failure)); });
    return () => { alive.current = false; };
  }, [tripId, attempt]);

  function openOnMap(place: JournalPlace) {
    Object.assign(mapRedirectState, mapTarget(place));
    router.push('/map');
  }

  async function remove(place: JournalPlace) {
    if (removingId) return;
    setRemovingId(place.id);
    setError(null);
    try {
      await journalPlacesApi.remove(tripId, place.id);
    } catch (failure) {
      // Already gone, for example removed on another device: the result is the one the user wanted.
      if ((failure as { status?: number } | null)?.status !== 404) {
        if (alive.current) { setError(placesError(failure)); setRemovingId(null); }
        return;
      }
    }
    if (!alive.current) return;
    setPlaces(current => current?.filter(item => item.id !== place.id) ?? null);
    setRemovingId(null);
    setConfirmingId(null);
  }

  return <View style={styles.section}>
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.eyebrow}>TARGET LOCATIONS</Text>
        <Text accessibilityRole="header" style={styles.heading}>
          Places to visit{places?.length ? ` (${places.length})` : ''}
        </Text>
      </View>
      {canAdd && places && <Action label={adding ? 'Close search' : 'Add place'} icon={adding ? X : Plus} primary={!adding}
        onPress={() => setAdding(open => !open)} />}
    </View>

    {!canAdd && <Text style={styles.muted}>
      Places can be added only to trips in Romania, the area covered by the WalkAround map.
    </Text>}
    {!places && !error && <ActivityIndicator color={BLUE} accessibilityLabel="Loading places" />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!places && !!error && <Action label="Retry places" icon={MapPin}
      onPress={() => { setError(null); setAttempt(value => value + 1); }} />}

    {adding && canAdd && places && <PlaceSearch tripId={tripId} saved={places}
      onAdded={place => setPlaces(current => current?.some(item => item.id === place.id) ? current : [...current ?? [], place])} />}

    {canAdd && places?.length === 0 && !adding && <Text style={styles.muted}>
      No places yet. Search for restaurants, museums, tourist attractions and more, then open them on the map.
    </Text>}

    {places?.map(place => <View key={place.id} style={styles.card}>
      <Text style={styles.name}>{place.name}</Text>
      <Text style={styles.muted}>{placeSummary(place)}</Text>
      {confirmingId === place.id
        ? <View style={styles.actions}>
          <Action label={removingId === place.id ? 'Removing…' : 'Confirm remove'} icon={Trash2} danger
            disabled={!!removingId} onPress={() => { void remove(place); }} />
          <Action label="Cancel" icon={X} disabled={!!removingId} onPress={() => setConfirmingId(null)} />
        </View>
        : <View style={styles.actions}>
          <Action label="View on map" accessibilityLabel={`View ${place.name} on map`} icon={MapIcon} onPress={() => openOnMap(place)} />
          <Action label="Remove" accessibilityLabel={`Remove ${place.name}`} icon={Trash2} disabled={!!removingId}
            onPress={() => setConfirmingId(place.id)} />
        </View>}
    </View>)}
  </View>;
}

function PlaceSearch({ tripId, saved, onAdded }: {
  tripId: string; saved: JournalPlace[]; onAdded(place: JournalPlace): void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; items: PlaceSuggestion[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [addingId, setAddingId] = useState<string | null>(null);
  const alive = useRef(true);
  const text = query.trim();

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (text.length < MIN_SEARCH_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      journalPlacesApi.search(tripId, text, controller.signal)
        .then(items => { if (!controller.signal.aborted) setResults({ query: text, items }); })
        .catch(failure => { if (!controller.signal.aborted) { setError(placesError(failure)); setSearchFailed(true); } })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, SEARCH_DELAY_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tripId, text, attempt]);

  function changeQuery(value: string) {
    setQuery(value);
    if (value.trim() === text) return;
    setResults(null);
    setError(null);
    setSearchFailed(false);
    setSearching(false);
  }

  async function add(place: PlaceSuggestion) {
    if (addingId) return;
    setAddingId(place.poiId);
    setError(null);
    try {
      const added = await journalPlacesApi.add(tripId, place);
      if (alive.current) onAdded(added);
    } catch (failure) {
      if (alive.current) setError(placesError(failure));
    } finally {
      if (alive.current) setAddingId(null);
    }
  }

  return <View style={styles.search}>
    <View style={styles.searchBox}>
      <Search size={18} color={MUTED} />
      <TextInput value={query} onChangeText={changeQuery} autoFocus autoCorrect={false} maxLength={120} returnKeyType="search"
        accessibilityLabel="Search places to visit" placeholder="Restaurant, museum, attraction…"
        placeholderTextColor={MUTED} style={styles.searchInput} />
      {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear place search" hitSlop={8}
        onPress={() => changeQuery('')}><X size={18} color={MUTED} /></Pressable>}
    </View>
    {searching && <ActivityIndicator color={BLUE} accessibilityLabel="Searching places" />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {searchFailed && <Action label="Try again" accessibilityLabel="Try the search again" icon={RefreshCw}
      onPress={() => { setError(null); setSearchFailed(false); setAttempt(value => value + 1); }} />}
    {results?.items.length === 0 && <Text style={styles.muted}>
      No places on the map match “{results.query}”. Try the full name or add the city.
    </Text>}
    {results?.items.map(place => {
      const isSaved = saved.some(item => item.poiId === place.poiId);
      return <Pressable key={place.poiId} accessibilityRole="button" disabled={isSaved || !!addingId}
        accessibilityLabel={isSaved ? `${place.name} is already added` : `Add ${place.name}, ${placeSummary(place)}`}
        accessibilityState={{ disabled: isSaved || !!addingId }}
        onPress={() => { void add(place); }} style={styles.result}>
        <View style={styles.headerText}>
          <Text style={styles.resultName}>{place.name}</Text>
          <Text style={styles.muted}>{placeSummary(place)}</Text>
        </View>
        {addingId === place.poiId ? <ActivityIndicator color={BLUE} accessibilityLabel={`Adding ${place.name}`} />
          : isSaved ? <Check size={20} color="#1f8a55" /> : <Plus size={20} color={BLUE} />}
      </Pressable>;
    })}
  </View>;
}

function Action({ label, accessibilityLabel = label, icon: Icon, onPress, disabled = false, primary = false, danger = false }: {
  label: string; accessibilityLabel?: string; icon: LucideIcon; onPress(): void;
  disabled?: boolean; primary?: boolean; danger?: boolean;
}) {
  const filled = primary || danger;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} onPress={onPress}
    style={[styles.action, primary && styles.primary, danger && styles.danger, disabled && styles.dim]}>
    <Icon size={18} color={filled ? '#fff' : BLUE} />
    <Text style={[styles.actionText, filled && styles.white]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { gap: 14, paddingTop: 18, borderTopWidth: 1, borderColor: '#dce2e9' },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 4 },
  eyebrow: { color: BLUE, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  heading: { color: INK, fontSize: 25, lineHeight: 32, fontWeight: '800' },
  muted: { color: MUTED, fontSize: 13, lineHeight: 20 },
  error: { color: '#af2334', fontSize: 14, lineHeight: 21 },
  card: { padding: 16, gap: 6, borderRadius: 20, borderWidth: 1, borderColor: '#e1e7eb', backgroundColor: '#fff' },
  name: { color: INK, fontSize: 17, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 6 },
  action: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#e8eef6' },
  primary: { backgroundColor: BLUE },
  danger: { backgroundColor: '#bd2938' },
  dim: { opacity: 0.45 },
  actionText: { color: '#0053c5', fontSize: 14, fontWeight: '600' },
  white: { color: '#fff' },
  search: { gap: 10 },
  searchBox: { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: '#b7c2d0', backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, color: INK, fontSize: 15, paddingVertical: 10 },
  result: { minHeight: 56, padding: 12, gap: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: '#e1e7eb', backgroundColor: '#fff' },
  resultName: { color: INK, fontSize: 15, fontWeight: '600' },
});
