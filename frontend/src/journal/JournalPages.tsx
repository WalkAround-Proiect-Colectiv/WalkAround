import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ArrowLeft, CalendarDays, ChevronRight, Download, ImagePlus, MapPin, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react-native';
import type { SavedTripPlan } from '../tripplan/api/tripPlanning';
import { journalApi } from './client';
import { isSafeImageUrl, journalError, MAX_COVER_IMAGE_BYTES, type JournalDay, type JournalNote, type JournalTrip } from './api';
import { dateLabel } from './dates';
import JournalTripForm from './JournalTripForm';
import JournalDayForm from './JournalDayForm';
import JournalTimeline from './JournalTimeline';
import { Command, JournalPage, styles } from './ui';
import JournalNotesSection from './JournalNotesSection';
import JournalPlacesSection from '../journalplaces/JournalPlacesSection';

export function JournalScreen() {
  return <JournalPage title="Private journal" root><TripList /></JournalPage>;
}

function TripCardCover({ trip }: { trip: JournalTrip }) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const uri = isSafeImageUrl(trip.coverThumbnailUrl)
    ? trip.coverThumbnailUrl
    : isSafeImageUrl(trip.coverImageUrl)
      ? trip.coverImageUrl
      : null;

  if (!uri || failedUri === uri) return null;
  return (
    <Image
      source={{ uri }}
      style={styles.coverListImage}
      resizeMode="cover"
      onError={() => setFailedUri(uri)}
      accessibilityLabel={`${trip.title} cover image`}
      accessibilityIgnoresInvertColors
    />
  );
}

function TripList() {
  const router = useRouter();
  const [items, setItems] = useState<JournalTrip[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedQuery) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setDebouncedQuery(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, debouncedQuery]);

  const refresh = useCallback((query: string) => {
    const active = ++generation.current;
    return journalApi.list(0, query)
        .then(page => {
          if (generation.current === active) {
            setItems(page.items);
            setNext(page.nextPage);
            setError(null);
          }
        })
        .catch(failure => {
          if (generation.current === active) setError(journalError(failure));
        })
        .finally(() => {
          if (generation.current === active) {
            setLoading(false);
            setMore(false);
          }
        });
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh(debouncedQuery);
    return () => { generation.current += 1; };
  }, [refresh, debouncedQuery]));

  async function loadMore() {
    if (next === null || more) return;
    const active = generation.current;
    setMore(true);
    try {
      const page = await journalApi.list(next, debouncedQuery);
      if (active !== generation.current) return;
      setItems(current => [...current, ...page.items.filter(item => !current.some(existing => existing.id === item.id))]);
      setNext(page.nextPage);
      setError(null);
    } catch (failure) {
      if (active === generation.current) setError(journalError(failure));
    } finally {
      if (active === generation.current) setMore(false);
    }
  }

  return <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.between}><Text style={styles.heading}>Your trips</Text><View style={styles.row}>
      <Command label="Visited cities map" icon={MapPin} onPress={() => router.push('/journal/map')} />
      <Command label="Add trip" icon={Plus} primary onPress={() => router.push('/journal/new')} />
    </View></View>
    <View style={styles.searchRow}>
      <Search size={18} color="#637084" />
      <TextInput
          accessibilityLabel="Search journal trips"
          placeholder="Search by trip title or city"
          placeholderTextColor="#637084"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.searchInput}
      />
      {searchQuery.length > 0 && (
          <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => {
                setSearchQuery('');
                if (debouncedQuery !== '') {
                  setLoading(true);
                  setDebouncedQuery('');
                }
              }}
              style={styles.clearButton}
          >
            <X size={18} color="#637084" />
          </Pressable>
      )}
    </View>
    {loading && <ActivityIndicator color="#0065EB" accessibilityLabel="Loading journal" />}
    {!!error && <View style={styles.field}><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Command label="Retry journal" icon={RefreshCw} onPress={() => { setLoading(true); void refresh(debouncedQuery); }} /></View>}
    {!loading && !error && !items.length && (
        <Text style={styles.muted}>{debouncedQuery ? `No trips match "${debouncedQuery}".` : 'No trips yet.'}</Text>
    )}
    {items.map(trip => <Pressable key={trip.id} accessibilityRole="button" accessibilityLabel={`Open ${trip.title}`}
      style={styles.tripRow} onPress={() => router.push({ pathname: '/journal/[id]', params: { id: trip.id } })}>
      <TripCardCover trip={trip} />
      <View style={styles.between}><Text style={styles.heading}>{trip.title}</Text><ChevronRight size={20} color="#0065EB" /></View>
      <View style={styles.row}><MapPin size={16} color="#637084" /><Text style={styles.text}>{trip.destinationCity}, {trip.countryName}</Text></View>
      <Text style={styles.muted}>{dateLabel(trip.startDate)} - {dateLabel(trip.endDate)}</Text>
    </Pressable>)}
    {next !== null && <Command label={more ? 'Loading trips' : 'Load more trips'} icon={RefreshCw} disabled={more} onPress={() => { void loadMore(); }} />}
  </ScrollView>;
}

export function JournalCreateScreen() {
  return <JournalPage title="Add journal trip"><CreateTrip /></JournalPage>;
}

function CreateTrip() {
  const router = useRouter();
  const [mode, setMode] = useState<'manual' | 'import'>('manual');
  const [source, setSource] = useState<SavedTripPlan | null>(null);
  const [today, setToday] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    journalApi.settings().then(settings => { if (active) setToday(settings.today); })
      .catch(failure => { if (active) setError(journalError(failure)); });
    return () => { active = false; };
  }, [attempt]);
  return <View style={styles.fill}>
    <View style={[styles.content, { paddingBottom: 12, paddingTop: 16 }]}>
      <View accessibilityRole="tablist" style={styles.row}>
        <Pressable accessibilityRole="tab" accessibilityLabel="Create manually" accessibilityState={{ selected: mode === 'manual' }}
          onPress={() => { setMode('manual'); setSource(null); }} style={[styles.command, mode === 'manual' && styles.primary]}>
          <Plus size={18} color={mode === 'manual' ? '#fff' : '#0065EB'} /><Text style={[styles.commandText, mode === 'manual' && styles.white]}>Create manually</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityLabel="Import saved plan" accessibilityState={{ selected: mode === 'import' }}
          onPress={() => { setMode('import'); setSource(null); }} style={[styles.command, mode === 'import' && styles.primary]}>
          <Download size={18} color={mode === 'import' ? '#fff' : '#0065EB'} /><Text style={[styles.commandText, mode === 'import' && styles.white]}>Import saved plan</Text>
        </Pressable>
      </View>
      {!!source && <Command label="Choose another plan" icon={ArrowLeft} onPress={() => setSource(null)} />}
      {!!error && <View style={styles.field}><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <Command label="Retry" icon={RefreshCw} onPress={() => { setError(null); setAttempt(value => value + 1); }} /></View>}
    </View>
    {!today ? !error && <ActivityIndicator accessibilityLabel="Loading trip calendar" color="#0065EB" />
      : mode === 'import' && !source ? <PlanPicker onSelect={setSource} />
        : <JournalTripForm key={source?.id ?? 'manual'} today={today} source={source ?? undefined}
          onSaved={trip => router.replace({ pathname: '/journal/[id]', params: { id: trip.id } })} onCancel={() => router.replace('/journal')} />}
  </View>;
}

function PlanPicker({ onSelect }: { onSelect(plan: SavedTripPlan): void }) {
  const [items, setItems] = useState<SavedTripPlan[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    journalApi.plans().then(page => { if (active.current) { setItems(page.items); setNext(page.nextPage); } })
      .catch(failure => { if (active.current) setError(journalError(failure)); })
      .finally(() => { if (active.current) setLoading(false); });
    return () => { active.current = false; };
  }, [attempt]);
  async function loadMore() {
    if (next === null || loading) return;
    setLoading(true);
    try { const page = await journalApi.plans(next); if (active.current) { setItems(current => [...current, ...page.items]); setNext(page.nextPage); } }
    catch (failure) { if (active.current) setError(journalError(failure)); }
    finally { if (active.current) setLoading(false); }
  }
  return <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.heading}>Personal saved plans</Text>
    {loading && <ActivityIndicator accessibilityLabel="Loading saved plans" color="#0065EB" />}
    {!!error && <View style={styles.field}><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Command label="Retry saved plans" icon={RefreshCw} onPress={() => { setError(null); setLoading(true); setAttempt(value => value + 1); }} /></View>}
    {!loading && !error && !items.length && <Text style={styles.muted}>No personal saved plans yet.</Text>}
    {items.map(plan => <Pressable key={plan.id} accessibilityRole="button" accessibilityLabel={`Import ${plan.title}`} style={styles.tripRow} onPress={() => onSelect(plan)}>
      <Text style={styles.heading}>{plan.title}</Text><Text style={styles.text}>{plan.destinationCity}, {plan.countryCode}</Text>
      <Text style={styles.muted}>{dateLabel(plan.departureFrom.slice(0, 10))} - {dateLabel(plan.departureUntil.slice(0, 10))} | {plan.stayingNights} nights</Text>
    </Pressable>)}
    {next !== null && <Command label="Load more saved plans" icon={RefreshCw} disabled={loading} onPress={() => { void loadMore(); }} />}
  </ScrollView>;
}

export function JournalTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <JournalPage title="Journal trip"><TripDetail key={id} id={id} /></JournalPage>;
}

function TripDetail({ id }: { id: string }) {
  const router = useRouter();
  const [trip, setTrip] = useState<JournalTrip | null>(null);
  const [days, setDays] = useState<JournalDay[]>([]);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [creatingDay, setCreatingDay] = useState(false);
  const [editingDay, setEditingDay] = useState<JournalDay | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverImageFailed, setCoverImageFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  const [notes, setNotes] = useState<JournalNote[]>([]);

  useEffect(() => {
    alive.current = true;
    Promise.all([
      journalApi.get(id),
      journalApi.settings(),
      journalApi.days(id),
      journalApi.notes(id),
    ])
      .then(([found, settings, foundDays, foundNotes]) => {
        if (alive.current) {
          setTrip(found);
          setDays(foundDays);
          setNotes(foundNotes);
          setCoverImageFailed(false);
          setToday(settings.today);
        }
      })
      .catch(failure => {
        if (alive.current) setError(journalError(failure));
      })
      .finally(() => {
        if (alive.current) setLoading(false);
      });
    return () => { alive.current = false; };
  }, [id, attempt]);

  async function uploadCover() {
    if (!trip || uploadingCover || deleting) return;
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_COVER_IMAGE_BYTES) {
      setError('The selected cover image is too large. Choose one under 5 MB.');
      return;
    }
    setUploadingCover(true);
    try {
      const updated = await journalApi.uploadCoverImage(trip.id, asset);
      if (alive.current) { setTrip(updated); setCoverImageFailed(false); }
    } catch (failure) {
      if (alive.current) setError(journalError(failure));
    } finally {
      if (alive.current) setUploadingCover(false);
    }
  }

  async function removeCover() {
    if (!trip || uploadingCover || deleting) return;
    setUploadingCover(true);
    setError(null);
    try {
      const updated = await journalApi.removeCoverImage(trip.id);
      if (alive.current) { setTrip(updated); setCoverImageFailed(false); }
    } catch (failure) {
      if (alive.current) setError(journalError(failure));
    } finally {
      if (alive.current) setUploadingCover(false);
    }
  }

  async function remove() {
    if (deleting) return;
    setDeleting(true); setError(null);
    try { await journalApi.remove(id); if (alive.current) router.replace('/journal'); }
    catch (failure) { if (alive.current) { setError(journalError(failure)); setDeleting(false); } }
  }

  if (editing && trip) return <JournalTripForm today={today} trip={trip} onSaved={saved => { setTrip(saved); setCoverImageFailed(false); setEditing(false); }} onCancel={() => setEditing(false)} />;
  if (creatingDay && trip) return <JournalDayForm trip={trip} onSaved={saved => {
    setDays(current => [...current.filter(day => day.id !== saved.id), saved]);
    setCreatingDay(false);
  }} onCancel={() => setCreatingDay(false)} />;
  if (editingDay && trip) return <JournalDayForm trip={trip} day={editingDay} onSaved={saved => {
    setDays(current => current.map(day => day.id === saved.id ? saved : day));
    setEditingDay(null);
  }} onCancel={() => setEditingDay(null)} />;

  const coverUri = trip && isSafeImageUrl(trip.coverImageUrl) ? trip.coverImageUrl : null;

  return <ScrollView contentContainerStyle={styles.content}>
    {loading && <ActivityIndicator color="#0065EB" accessibilityLabel="Loading journal trip" />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!loading && !trip && <Command label="Retry trip" icon={RefreshCw} onPress={() => { setLoading(true); setError(null); setAttempt(value => value + 1); }} />}
    {trip && <>
      <View style={detail.hero}>
        {coverUri && !coverImageFailed ? <Image source={{ uri: coverUri }} style={detail.heroImage}
          resizeMode="cover" onError={() => setCoverImageFailed(true)} accessibilityLabel={`${trip.title} cover image`}
          accessibilityIgnoresInvertColors /> : <View style={detail.heroFallback} />}
        <View style={detail.heroShade} />
        <View style={detail.heroContent}>
          <Text style={detail.heroEyebrow}>PRIVATE JOURNAL</Text>
          <Text accessibilityRole="header" style={detail.heroTitle}>{trip.title}</Text>
          <View style={detail.heroMeta}><MapPin size={17} color="#fff" />
            <Text style={detail.heroMetaText}>{trip.destinationCity}, {trip.countryName}</Text></View>
          <View style={detail.heroMeta}><CalendarDays size={17} color="#fff" />
            <Text style={detail.heroMetaText}>{dateLabel(trip.startDate)} - {dateLabel(trip.endDate)}</Text></View>
        </View>
      </View>
      <Text style={detail.tripDescription}>{trip.description}</Text>
      <View style={detail.coverActions}>
        <Command
          label={uploadingCover ? 'Uploading cover…' : (coverUri ? 'Change cover image' : 'Add cover image')}
          icon={ImagePlus}
          disabled={uploadingCover || deleting}
          onPress={() => { void uploadCover(); }}
        />
        {coverUri && (
          <Command
            label="Remove cover"
            icon={Trash2}
            disabled={uploadingCover || deleting}
            onPress={() => { void removeCover(); }}
          />
        )}
      </View>
      <JournalTimeline trip={trip} days={days} onAdd={() => setCreatingDay(true)} onEdit={setEditingDay}
        onDelete={async day => {
          await journalApi.removeDay(id, day.id);
          setDays(current => current.filter(item => item.id !== day.id));
        }} />
      <JournalPlacesSection tripId={trip.id} countryCode={trip.countryCode} />
      <JournalNotesSection tripId={trip.id} notes={notes} onNotesChange={setNotes} />
      <View style={detail.management}>
        <Text style={styles.label}>Trip settings</Text>
        <View style={styles.row}>
          <Command label="Edit trip" icon={Pencil} disabled={deleting || uploadingCover} onPress={() => { setError(null); setEditing(true); setConfirming(false); }} />
          <Command label="Delete trip" icon={Trash2} disabled={deleting || uploadingCover} onPress={() => setConfirming(true)} />
        </View>
        {confirming && <View style={styles.warning}>
          <Text style={styles.text}>Delete {trip.title} from your private journal?</Text>
          <View style={styles.row}><Command label={deleting ? 'Deleting trip' : 'Confirm deletion'} icon={Trash2} danger disabled={deleting} onPress={() => { void remove(); }} />
            <Command label="Cancel deletion" icon={X} disabled={deleting} onPress={() => setConfirming(false)} /></View>
        </View>}
      </View>
    </>}
  </ScrollView>;
}

const detail = StyleSheet.create({
  hero: { height: 310, borderRadius: 28, overflow: 'hidden', backgroundColor: '#d9e8fb', justifyContent: 'flex-end' },
  heroImage: { position: 'absolute', width: '100%', height: '100%' },
  heroFallback: { position: 'absolute', width: '100%', height: '100%', backgroundColor: '#2a74bc' },
  heroShade: { position: 'absolute', width: '100%', height: '100%', backgroundColor: '#0b203e88' },
  heroContent: { padding: 24, gap: 8 },
  heroEyebrow: { color: '#bdf1df', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  heroTitle: { color: '#fff', fontSize: 34, lineHeight: 40, fontWeight: '800' },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroMetaText: { color: '#fff', fontSize: 14, fontWeight: '600', flexShrink: 1 },
  tripDescription: { color: '#354257', fontSize: 16, lineHeight: 25 },
  coverActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  management: { borderTopWidth: 1, borderColor: '#dce2e9', paddingTop: 18, gap: 12 },
});
