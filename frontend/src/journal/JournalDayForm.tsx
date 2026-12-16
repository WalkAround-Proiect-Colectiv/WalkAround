import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { CalendarDays, Check, Clock3, ImagePlus, MapPin, Search, X } from 'lucide-react-native';
import CalendarPicker from '../tripplan/components/CalendarPicker';
import ClockPicker from '../calendar/components/ClockPicker';
import { journalApi } from './client';
import { isSafeImageUrl, journalError, MAX_COVER_IMAGE_BYTES, MAX_DAY_VIDEO_BYTES,
  type JournalDay, type JournalDayInput, type JournalLocation, type JournalTrip } from './api';
import type { JournalVoiceClip } from './api';
import { dateLabel } from './dates';
import { Command, Field, styles as shared } from './ui';
import RichStoryEditor from './RichStoryEditor';
import JournalDayTags from './JournalDayTags';
import type { StoryMediaItem } from './JournalStoryMedia';
import { parseStory, placeMedia, removeMedia, serializeStory } from './richText';

export default function JournalDayForm({ trip, day, onSaved, onCancel }: {
  trip: JournalTrip;
  day?: JournalDay;
  onSaved(day: JournalDay): void;
  onCancel(): void;
}) {
  const [title, setTitle] = useState(day?.title ?? '');
  const [tags, setTags] = useState<string[]>(day?.tags ?? []);
  const [description, setDescription] = useState(() => {
    let story = parseStory(day?.description);
    for (const item of day?.media ?? []) {
      if (!story.media.some(placement => placement.id === item.id)) {
        story = placeMedia(story, item.id, story.text.length);
      }
    }
    return story;
  });
  const [date, setDate] = useState(day?.occurredAt.slice(0, 10) ?? trip.startDate);
  const [hour, setHour] = useState(day ? Number(day.occurredAt.slice(11, 13)) : 12);
  const [minute, setMinute] = useState(day ? Number(day.occurredAt.slice(14, 16)) : 0);
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [query, setQuery] = useState(day?.locationName ?? '');
  const [location, setLocation] = useState<JournalLocation | null>(
    day?.locationName && day.latitude != null && day.longitude != null
      ? { name: day.locationName, detail: day.locationDetail ?? '', latitude: day.latitude, longitude: day.longitude }
      : null,
  );
  const [suggestions, setSuggestions] = useState<JournalLocation[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [cover, setCover] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [removeExistingCover, setRemoveExistingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedDay, setSavedDay] = useState<JournalDay | null>(null);
  const [coverUploadFailed, setCoverUploadFailed] = useState(false);
  const [mediaUploadFailed, setMediaUploadFailed] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<(
    { id: string; kind: 'IMAGE' | 'VIDEO'; asset: ImagePicker.ImagePickerAsset }
    | { id: string; kind: 'VOICE'; clip: JournalVoiceClip }
  )[]>([]);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<{ key: string; id: string } | null>(null);
  const searchVersion = useRef(0);

  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const savedCover = isSafeImageUrl(day?.coverImageUrl) ? day.coverImageUrl
    : isSafeImageUrl(day?.coverThumbnailUrl) ? day.coverThumbnailUrl : null;
  const existingCover = removeExistingCover ? null : savedCover;
  const coverUri = cover?.uri ?? existingCover;
  const storyMedia: StoryMediaItem[] = [
    ...((savedDay?.media ?? day?.media ?? []).filter(item => !removedMediaIds.includes(item.id))),
    ...pendingMedia.filter(item => !(savedDay?.media ?? []).some(saved => saved.id === item.id)).map(item => ({
      id: item.id, kind: item.kind, url: item.kind === 'VOICE' ? item.clip.uri : item.asset.uri,
      thumbnailUrl: null, durationSeconds: item.kind === 'VOICE' ? item.clip.durationSeconds : null,
      contentType: item.kind === 'VOICE' ? item.clip.mimeType : null, sizeBytes: null, pending: true,
    })),
  ];
  const changeCover = async (persisted: JournalDay) => {
    if (cover) return journalApi.uploadDayCover(trip.id, persisted.id, cover);
    if (day && removeExistingCover) return journalApi.removeDayCover(trip.id, persisted.id);
    return persisted;
  };

  async function search() {
    const text = query.trim();
    if (text.length < 2) {
      setError('Enter at least two characters to find a place.');
      return;
    }
    const version = ++searchVersion.current;
    setSearching(true);
    setSearched(false);
    setSuggestions([]);
    setError(null);
    try {
      const results = await journalApi.locations(trip.id, text);
      if (searchVersion.current === version) {
        setSuggestions(results);
        setSearched(true);
      }
    } catch (failure) {
      if (searchVersion.current === version) setError(journalError(failure));
    } finally {
      if (searchVersion.current === version) setSearching(false);
    }
  }

  async function pickCover() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_COVER_IMAGE_BYTES) {
      setError('Choose a cover image under 5 MB.');
      return;
    }
    setCover(asset);
    setRemoveExistingCover(false);
    setError(null);
  }

  async function pickStoryMedia(kind: 'IMAGE' | 'VIDEO', position: number) {
    if (saving || storyMedia.length >= 20) {
      setError('A story can contain up to 20 media items.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'IMAGE' ? ['images'] : ['videos'], quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const mime = asset.file?.type || asset.mimeType;
      const size = asset.file?.size ?? asset.fileSize;
      if (mime && (kind === 'VIDEO' ? mime !== 'video/mp4' : mime !== 'image/jpeg' && mime !== 'image/png')) {
        setError(kind === 'VIDEO' ? 'Choose an MP4 video.' : 'Choose a JPEG or PNG image.');
        return;
      }
      if (size != null && size > (kind === 'VIDEO' ? MAX_DAY_VIDEO_BYTES : MAX_COVER_IMAGE_BYTES)) {
        setError(kind === 'VIDEO' ? 'Choose a video under 20 MB.' : 'Choose an image under 5 MB.');
        return;
      }
      const id = Crypto.randomUUID();
      setPendingMedia(current => [...current, { id, kind, asset }]);
      setDescription(current => placeMedia(current, id, position));
      setError(null);
    } catch (failure) {
      setError(journalError(failure));
    }
  }

  function addVoice(clip: JournalVoiceClip, position: number) {
    if (saving || savedDay || storyMedia.length >= 20) {
      setError('A story can contain up to 20 media items.');
      return;
    }
    const id = Crypto.randomUUID();
    setPendingMedia(current => [...current, { id, kind: 'VOICE', clip }]);
    setDescription(current => placeMedia(current, id, position));
    setError(null);
  }

  function removeStoryMedia(id: string) {
    setDescription(current => removeMedia(current, id));
    if (pendingMedia.some(item => item.id === id)) {
      setPendingMedia(current => current.filter(item => item.id !== id));
    } else {
      setRemovedMediaIds(current => [...current, id]);
    }
  }

  function moveStoryMedia(id: string, position: number) {
    setDescription(current => placeMedia(current, id, position));
  }

  async function syncStoryMedia(dayToSync: JournalDay): Promise<JournalDay> {
    let updated = dayToSync;
    for (const id of removedMediaIds) {
      await journalApi.removeDayMedia(trip.id, updated.id, id);
      updated = { ...updated, media: (updated.media ?? []).filter(media => media.id !== id),
        description: serializeStory(description) };
      setSavedDay(updated);
      setRemovedMediaIds(current => current.filter(mediaId => mediaId !== id));
    }
    for (const item of pendingMedia) {
      const stored = item.kind === 'VOICE'
        ? await journalApi.uploadDayVoice(trip.id, updated.id, item.id, item.clip)
        : await journalApi.uploadDayMedia(trip.id, updated.id, item.id, item.kind, item.asset);
      updated = { ...updated, media: [...(updated.media ?? []).filter(media => media.id !== stored.id), stored] };
      setSavedDay(updated);
      setPendingMedia(current => current.filter(media => media.id !== item.id));
    }
    return { ...updated, description: serializeStory(description) };
  }

  async function continueSavedDay() {
    if (!savedDay || saving) return;
    if (pendingMedia.length === 0) {
      onSaved(savedDay);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const kept = pendingMedia.reduce((story, item) => removeMedia(story, item.id), description);
      const updated = await journalApi.updateDay(trip.id, savedDay.id, {
        requestId: savedDay.id,
        title: savedDay.title,
        description: serializeStory(kept),
        occurredAt: savedDay.occurredAt,
        locationName: savedDay.locationName,
        locationDetail: savedDay.locationDetail,
        latitude: savedDay.latitude,
        longitude: savedDay.longitude,
        tags: savedDay.tags,
      });
      setDescription(kept);
      setPendingMedia([]);
      onSaved(updated);
    } catch (failure) {
      setError(journalError(failure));
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (saving) return;
    if (savedDay) {
      setSaving(true);
      setError(null);
      setCoverUploadFailed(false);
      setMediaUploadFailed(false);
      let stage: 'media' | 'cover' = 'media';
      try {
        const withMedia = await syncStoryMedia(savedDay);
        stage = 'cover';
        onSaved(await changeCover(withMedia));
      } catch (failure) {
        if (stage === 'media') setMediaUploadFailed(true);
        else setCoverUploadFailed(true);
        setError(journalError(failure));
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!title.trim() || title.trim().length > 120 || description.text.length > 4000) {
      setError('Add a title of up to 120 characters.');
      return;
    }
    const inputWithoutId = {
      title: title.trim(), description: serializeStory(description), occurredAt: `${date}T${time}:00`,
      locationName: location?.name ?? null, locationDetail: location?.detail ?? null,
      latitude: location?.latitude ?? null, longitude: location?.longitude ?? null, tags,
    };
    const key = JSON.stringify(inputWithoutId);
    if (!day && (!request.current || request.current.key !== key)) {
      request.current = { key, id: Crypto.randomUUID() };
    }
    const input: JournalDayInput = { ...inputWithoutId, requestId: day?.id ?? request.current!.id };
    setSaving(true);
    setError(null);
    setCoverUploadFailed(false);
    setMediaUploadFailed(false);
    let persisted: JournalDay | null = null;
    let stage: 'day' | 'media' | 'cover' = 'day';
    try {
      const updated = day
        ? await journalApi.updateDay(trip.id, day.id, input)
        : await journalApi.createDay(trip.id, input);
      persisted = updated;
      setSavedDay(updated);
      stage = 'media';
      const withMedia = await syncStoryMedia(updated);
      stage = 'cover';
      onSaved(await changeCover(withMedia));
    } catch (failure) {
      if (stage === 'media') setMediaUploadFailed(true);
      if (stage === 'cover') setCoverUploadFailed(true);
      setError(persisted ? 'The day was saved, but a media upload or cover change failed. Retry or continue with the saved story.' : journalError(failure));
    } finally {
      setSaving(false);
    }
  }

  return <ScrollView contentContainerStyle={sheet.content} keyboardShouldPersistTaps="handled">
    <View style={sheet.intro}>
      <Text style={sheet.eyebrow}>{day ? 'YOUR CHAPTER' : 'A NEW CHAPTER'}</Text>
      <Text accessibilityRole="header" style={sheet.title}>{day ? 'Edit this day' : 'Tell the story of this day'}</Text>
      <Text style={shared.text}>{day ? 'Refine the details of this moment.' : 'Give this day a title. Add a story, place, or photo whenever you like.'}</Text>
    </View>

    <Field label="Cover photo">
      <Pressable accessibilityRole="button" accessibilityLabel={coverUri ? 'Change day cover photo' : 'Add day cover photo'}
        disabled={saving} onPress={() => { void pickCover(); }} style={sheet.coverPicker}>
        {coverUri ? <Image source={{ uri: coverUri }} style={sheet.coverImage} resizeMode="cover" /> : <>
          <ImagePlus size={28} color="#0065EB" />
          <Text style={sheet.coverText}>Add a photo that sets the scene</Text>
        </>}
      </Pressable>
      {coverUri && <Command label="Remove photo" icon={X} disabled={saving} onPress={() => {
        setCover(null);
        setRemoveExistingCover(!!savedCover);
      }} />}
    </Field>

    <Field label="Day title">
      <TextInput value={title} onChangeText={setTitle} editable={!savedDay} maxLength={120} placeholder="A morning worth remembering"
        placeholderTextColor="#69788b" style={sheet.input} accessibilityLabel="Day title" />
    </Field>

    <JournalDayTags value={tags} onChange={setTags} disabled={saving || !!savedDay} />

    <Field label="Your story">
      <RichStoryEditor value={description} onChange={setDescription} disabled={!!savedDay}
        tripId={trip.id} dayId={savedDay?.id ?? day?.id} media={storyMedia} mediaEditable={!saving && !savedDay}
        onAddImage={position => { void pickStoryMedia('IMAGE', position); }}
        onAddVideo={position => { void pickStoryMedia('VIDEO', position); }}
        onAddVoice={addVoice}
        onRemoveMedia={removeStoryMedia} onMoveMedia={moveStoryMedia} />
    </Field>

    <View style={sheet.dateRow}>
      <View style={sheet.dateColumn}><Text style={shared.label}>Date</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Choose date, ${dateLabel(date)}`}
          disabled={!!savedDay} onPress={() => setShowDate(true)} style={sheet.picker}>
          <CalendarDays size={20} color="#0065EB" /><Text style={sheet.pickerText}>{dateLabel(date)}</Text>
        </Pressable>
      </View>
      <View style={sheet.dateColumn}><Text style={shared.label}>Time</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Choose time, ${time}`}
          disabled={!!savedDay} onPress={() => setShowTime(true)} style={sheet.picker}>
          <Clock3 size={20} color="#0065EB" /><Text style={sheet.pickerText}>{time}</Text>
        </Pressable>
      </View>
    </View>

    <Field label="Location (optional)">
      <View style={sheet.searchRow}>
        <TextInput value={query} editable={!savedDay} onChangeText={value => {
          searchVersion.current += 1;
          setQuery(value);
          setLocation(null);
          setSuggestions([]);
          setSearched(false);
        }} placeholder="Search a place in this country" placeholderTextColor="#69788b"
          style={[sheet.input, sheet.searchInput]} accessibilityLabel="Search day location"
          onSubmitEditing={() => { void search(); }} />
        <Command label="Search" icon={Search} onPress={() => { void search(); }} disabled={searching || !!savedDay} />
      </View>
      {searching && <ActivityIndicator color="#0065EB" accessibilityLabel="Searching places" />}
      {searched && suggestions.length === 0 && !location && <Text style={shared.muted}>
        No places found. Try the full place name, including the street or city.
      </Text>}
      {suggestions.map((place, index) => <Pressable key={`${place.latitude}-${place.longitude}-${index}`}
        accessibilityRole="button" accessibilityLabel={`Choose ${place.name}, ${place.detail}`}
        onPress={() => { setLocation(place); setQuery(place.name); setSuggestions([]); setError(null); }}
        style={sheet.suggestion}>
        <MapPin size={18} color="#0065EB" /><View style={sheet.suggestionText}>
          <Text style={sheet.placeName}>{place.name}</Text><Text style={shared.muted}>{place.detail}</Text>
        </View>
      </Pressable>)}
      {location && <View style={sheet.selected}><Check size={18} color="#16856a" />
        <Text style={sheet.selectedText}>{location.name}{location.detail ? ` · ${location.detail}` : ''}</Text>
      </View>}
      {location && <Command label="Remove location" icon={X} disabled={!!savedDay} onPress={() => {
        setLocation(null);
        setQuery('');
        setSuggestions([]);
        setSearched(false);
      }} />}
      {!!query.trim() && !location && !searching && !searched && <Text style={shared.muted}>
        Choose a search result to attach this place. You can also save without a location.
      </Text>}
      <Text style={shared.muted}>Place data © OpenStreetMap contributors</Text>
    </Field>

    {!!error && <Text accessibilityRole="alert" style={shared.error}>{error}</Text>}
    {savedDay && !saving && (!cover || coverUploadFailed || mediaUploadFailed) &&
      <Command label={mediaUploadFailed ? 'Continue with saved story' : isSafeImageUrl(savedDay.coverImageUrl) ? 'Continue with current cover' : 'Continue without cover'}
        icon={Check} onPress={() => { void continueSavedDay(); }} />}
    <View style={sheet.actions}>
      {!savedDay && <Command label="Cancel" icon={X} onPress={onCancel} disabled={saving} />}
      {(!savedDay || cover || removeExistingCover || pendingMedia.length > 0 || removedMediaIds.length > 0) &&
        <Command label={saving ? 'Saving day' : savedDay ? 'Retry media changes' : day ? 'Save changes' : 'Save day'}
        icon={Check} primary onPress={() => { void save(); }} disabled={saving} />}
    </View>

    <CalendarPicker label="Day date" value={date} visible={showDate} allowPastDates
      minimumDate={trip.startDate} maximumDate={trip.endDate} referenceDate={trip.startDate}
      onSelect={value => { setDate(value); setShowDate(false); }} onClose={() => setShowDate(false)} />
    <Modal visible={showTime} transparent animationType="fade" onRequestClose={() => setShowTime(false)}>
      <View style={sheet.modalBackdrop}><View style={sheet.clockSurface}>
        <ClockPicker label="Time" hour={hour} minute={minute} minuteOnly={false}
          onConfirm={(nextHour, nextMinute) => { setHour(nextHour); setMinute(nextMinute); setShowTime(false); }}
          onCancel={() => setShowTime(false)} />
      </View></View>
    </Modal>
  </ScrollView>;
}

const sheet = StyleSheet.create({
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 20, paddingBottom: 60, gap: 22 },
  intro: { gap: 8, paddingVertical: 8 },
  eyebrow: { color: '#0065EB', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#202632', fontSize: 30, lineHeight: 36, fontWeight: '800' },
  coverPicker: { height: 190, borderRadius: 24, backgroundColor: '#eaf2ff', borderWidth: 1, borderColor: '#c5d9fa',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 10 },
  coverImage: { width: '100%', height: '100%' }, coverText: { color: '#0053c5', fontWeight: '600' },
  input: { minHeight: 54, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#c5ccd6',
    paddingHorizontal: 16, paddingVertical: 12, color: '#202632', fontSize: 16 },
  story: { minHeight: 130, textAlignVertical: 'top' },
  dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, dateColumn: { flexGrow: 1, flexBasis: 150, gap: 8 },
  picker: { minHeight: 56, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#c5ccd6',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 },
  pickerText: { color: '#202632', fontSize: 15, fontWeight: '600' },
  searchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, searchInput: { flexGrow: 1, flexBasis: 180 },
  suggestion: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: 14, backgroundColor: '#fff' }, suggestionText: { flex: 1, gap: 2 },
  placeName: { color: '#202632', fontWeight: '700', fontSize: 15 },
  selected: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#e4f6ef' },
  selectedText: { color: '#145c4c', flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  modalBackdrop: { flex: 1, backgroundColor: '#20263288', alignItems: 'center', justifyContent: 'center', padding: 16 },
  clockSurface: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 28, overflow: 'hidden', backgroundColor: '#fff' },
});
