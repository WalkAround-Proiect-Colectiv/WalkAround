import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useSession } from '../login/components/SessionProvider';
import { searchCities, type CitySuggestion } from '../tripplan/api/tripPlanning';
import { journalApi } from './client';
import { journalError, type VisitedCity, type WishListCity } from './api';
import { JournalPage } from './ui';
import AtlasCanvas from './AtlasCanvas';
import { useVisitedCities } from './useVisitedCities';
import JournalCityCard from './JournalCityCard';

export default function VisitedMapScreen() {
  const { session } = useSession();
  const userId = session?.user.id;
  const { places, loading, error, retry } = useVisitedCities();
  const [mode, setMode] = useState<'visited' | 'wish'>('visited');
  const [selected, setSelected] = useState<VisitedCity | null>(null);
  const [selectedWish, setSelectedWish] = useState<WishListCity | null>(null);
  const [wishCities, setWishCities] = useState<WishListCity[]>([]);
  const [wishLoading, setWishLoading] = useState(true);
  const [wishError, setWishError] = useState('');
  const [wishAttempt, setWishAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const selectReferenceCity = useCallback((city: string) => {
    setMode('wish'); setQuery(city); setSuggestions([]); setSelected(null);
  }, []);
  const selectWishCity = useCallback((place: WishListCity) => {
    setSelectedWish(place); setConfirmRemove(false);
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    journalApi.wishListCities().then(items => { if (active) { setWishCities(items); setWishError(''); } })
      .catch(failure => { if (active) setWishError(journalError(failure)); })
      .finally(() => { if (active) setWishLoading(false); });
    return () => { active = false; };
  }, [userId, wishAttempt]);

  useEffect(() => {
    if (mode !== 'wish' || query.trim().length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      searchCities(query.trim()).then(items => { if (active) { setSuggestions(items); setWishError(''); } })
        .catch(() => { if (active) setWishError('Could not search cities. Try again.'); })
        .finally(() => { if (active) setSearching(false); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [mode, query]);

  async function addCity(city: CitySuggestion) {
    if (saving || city.latitude === null || city.longitude === null) return;
    setSaving(true); setWishError('');
    try {
      const saved = await journalApi.addWishListCity(city.name, city.countryCode);
      setWishCities(current => [saved, ...current.filter(item => item.id !== saved.id)]);
      setSelectedWish(saved); setQuery(''); setSuggestions([]);
    } catch (failure) { setWishError(journalError(failure)); }
    finally { setSaving(false); }
  }

  async function removeCity() {
    if (!selectedWish || saving) return;
    setSaving(true); setWishError('');
    try {
      await journalApi.removeWishListCity(selectedWish.id);
      setWishCities(current => current.filter(item => item.id !== selectedWish.id));
      setSelectedWish(null); setConfirmRemove(false);
    } catch (failure) { setWishError(journalError(failure)); }
    finally { setSaving(false); }
  }

  return <JournalPage title="Your travel map">
    <View style={styles.fill}>
      <AtlasCanvas places={places} onSelect={setSelected} wishCities={wishCities}
        onReferenceSelect={selectReferenceCity} onWishSelect={selectWishCity}
        selectedWishCityId={selectedWish?.id ?? null} mode={mode} />
      <View style={styles.controls}>
        <View style={styles.tabs} accessibilityRole="tablist">
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: mode === 'visited' }}
            onPress={() => { setMode('visited'); setSelectedWish(null); }} style={[styles.tab, mode === 'visited' && styles.active]}>
            <Text style={[styles.tabText, mode === 'visited' && styles.activeText]}>Visited</Text>
          </Pressable>
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: mode === 'wish' }}
            onPress={() => { setMode('wish'); setSelected(null); }} style={[styles.tab, mode === 'wish' && styles.active]}>
            <Text style={[styles.tabText, mode === 'wish' && styles.activeText]}>Wish list</Text>
          </Pressable>
        </View>
        {mode === 'wish' && <View style={styles.searchBox}>
          <View style={styles.searchRow}><Search size={18} color="#637084" />
            <TextInput value={query} onChangeText={value => { setQuery(value); setSuggestions([]); }}
              placeholder="Search a city to add" accessibilityLabel="Search a wish list city" style={styles.input} />
            {query.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Clear city search"
              onPress={() => { setQuery(''); setSuggestions([]); }}><X size={18} color="#637084" /></Pressable>}
          </View>
          {searching && <ActivityIndicator accessibilityLabel="Searching cities" />}
          {query.trim().length >= 2 && !searching && suggestions.length > 0 &&
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.results}>
              {suggestions.filter(city => city.latitude !== null && city.longitude !== null).map(city => {
                const alreadySaved = wishCities.some(item => item.countryCode === city.countryCode
                  && item.city.toLocaleLowerCase() === city.name.toLocaleLowerCase());
                return <Pressable key={`${city.countryCode}:${city.name}:${city.latitude}`} accessibilityRole="button"
                  accessibilityLabel={`${alreadySaved ? 'Saved' : 'Add'} ${city.name}, ${city.country}`}
                  disabled={saving || alreadySaved} onPress={() => { void addCity(city); }} style={styles.result}>
                  <Text style={styles.resultText}>{city.name}, {city.country}{alreadySaved ? ' · Saved' : ''}</Text>
                </Pressable>;
              })}
            </ScrollView>}
        </View>}
      </View>
      {mode === 'visited' && loading && <View style={styles.notice}><ActivityIndicator /><Text>Loading visited cities…</Text></View>}
      {mode === 'visited' && !!error && <Pressable style={styles.notice} onPress={retry}><Text>{error} Tap to retry.</Text></Pressable>}
      {mode === 'visited' && !loading && !error && !places.length && <View style={styles.notice}><Text>No visited cities yet.</Text></View>}
      {mode === 'wish' && wishLoading && <View style={styles.notice}><ActivityIndicator /><Text>Loading wish list…</Text></View>}
      {mode === 'wish' && !!wishError && <Pressable style={styles.notice} onPress={() => { setWishLoading(true); setWishAttempt(value => value + 1); }}>
        <Text accessibilityRole="alert">{wishError}</Text></Pressable>}
      {mode === 'visited' && selected && <JournalCityCard place={selected} onClose={() => setSelected(null)} />}
      {mode === 'wish' && selectedWish && <View style={styles.card}>
        <View style={styles.cardRow}><Text style={styles.cardTitle}>{selectedWish.city}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close wish list city" onPress={() => { setSelectedWish(null); setConfirmRemove(false); }}>
            <X size={20} color="#425669" /></Pressable></View>
        <Text style={styles.cardDetail}>Saved to your wish list</Text>
        {confirmRemove ? <View style={styles.cardRow}>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => { void removeCity(); }}><Text style={styles.remove}>Confirm remove</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirmRemove(false)}><Text style={styles.cancel}>Cancel</Text></Pressable>
        </View> : <Pressable accessibilityRole="button" onPress={() => setConfirmRemove(true)}><Text style={styles.remove}>Remove from wish list</Text></Pressable>}
      </View>}
    </View>
  </JournalPage>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, controls: { position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center', gap: 8 },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 22, padding: 4, elevation: 3 },
  tab: { paddingHorizontal: 22, paddingVertical: 10, borderRadius: 18 }, active: { backgroundColor: '#7650c4' },
  tabText: { color: '#425669', fontWeight: '700' }, activeText: { color: '#fff' },
  searchBox: { width: '100%', maxWidth: 450, backgroundColor: '#fff', borderRadius: 14, padding: 8, elevation: 3 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  input: { flex: 1, minHeight: 40, color: '#202632' }, results: { maxHeight: 185 },
  result: { padding: 11, borderTopWidth: 1, borderTopColor: '#edf0f4' }, resultText: { color: '#263447' },
  notice: { position: 'absolute', top: 170, alignSelf: 'center', backgroundColor: '#fff', padding: 14,
    borderRadius: 16, flexDirection: 'row', gap: 8, maxWidth: '90%' },
  card: { position: 'absolute', bottom: 24, alignSelf: 'center', backgroundColor: '#fff', padding: 17,
    borderRadius: 18, minWidth: 220, maxWidth: '90%', elevation: 5, gap: 12 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 18 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#17374c' }, cardDetail: { color: '#526477' },
  remove: { color: '#b5243c', fontWeight: '700', paddingVertical: 8 }, cancel: { color: '#0065eb', fontWeight: '700' },
});
