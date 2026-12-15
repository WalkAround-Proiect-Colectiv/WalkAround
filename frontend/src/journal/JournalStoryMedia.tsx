import { useEffect, useState, type ReactNode } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ImagePlus, Mic, Pause, Play, Trash2, Video as VideoIcon, X } from 'lucide-react-native';
import { ResizeMode, Video } from 'expo-av';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { isSafeImageUrl, type JournalDayMedia } from './api';
import { journalApi } from './client';
import RichStory from './RichStory';
import { sliceStory, type RichDocument } from './richText';

export type StoryMediaItem = JournalDayMedia & { pending?: boolean };

export function JournalStoryMediaActions({ onAddImage, onAddVideo, onRecordVoice, recording }: {
  onAddImage(): void;
  onAddVideo(): void;
  onRecordVoice(): void;
  recording: boolean;
}) {
  return <View style={styles.actions}>
    <Pressable accessibilityRole="button" accessibilityLabel="Insert image at cursor" onPress={onAddImage} style={styles.action}>
      <ImagePlus size={18} color="#0065EB" /><Text style={styles.actionText}>Image at cursor</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Insert video at cursor" onPress={onAddVideo} style={styles.action}>
      <VideoIcon size={18} color="#0065EB" /><Text style={styles.actionText}>Video at cursor</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Record voice at cursor" onPress={onRecordVoice}
      disabled={recording} style={styles.action}>
      <Mic size={18} color="#0065EB" /><Text style={styles.actionText}>Record voice</Text>
    </Pressable>
  </View>;
}

export function JournalStoryLayout({ document, tripId, dayId, items, onRemove, onMove }: {
  document: RichDocument;
  tripId: string;
  dayId?: string;
  items: StoryMediaItem[];
  onRemove?(id: string): void;
  onMove?(id: string): void;
}) {
  const placed = new Set(document.media.map(item => item.id));
  const placements = [...document.media].sort((a, b) => a.position - b.position);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const placement of placements) {
    if (placement.position > at) {
      parts.push(<RichStory key={`text-${at}-${placement.position}`} value={sliceStory(document, at, placement.position)}
        style={styles.storyText} />);
    }
    const item = items.find(media => media.id === placement.id);
    parts.push(item ? <MediaCard key={`media-${placement.id}`} tripId={tripId} dayId={dayId} item={item}
      onRemove={onRemove} onMove={onMove} />
      : <Text key={`missing-${placement.id}`} style={styles.muted}>This story media is unavailable.</Text>);
    at = placement.position;
  }
  if (at < document.text.length) {
    parts.push(<RichStory key={`text-${at}-end`} value={sliceStory(document, at, document.text.length)}
      style={styles.storyText} />);
  }
  for (const item of items) {
    if (!placed.has(item.id)) {
      parts.push(<MediaCard key={`unplaced-${item.id}`} tripId={tripId} dayId={dayId} item={item}
        onRemove={onRemove} onMove={onMove} />);
    }
  }
  return <View style={styles.section}>{parts}</View>;
}

function MediaCard({ tripId, dayId, item, onRemove, onMove }: {
  tripId: string;
  dayId?: string;
  item: StoryMediaItem;
  onRemove?(id: string): void;
  onMove?(id: string): void;
}) {
  const [url, setUrl] = useState(item.url);
  const [thumbnailUrl, setThumbnailUrl] = useState(item.thumbnailUrl);
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUrl(item.url);
    setThumbnailUrl(item.thumbnailUrl);
    setFailed(false);
  }, [item.url, item.thumbnailUrl]);

  async function refresh() {
    if (item.pending || !dayId) {
      setFailed(true);
      return;
    }
    try {
      const current = await journalApi.getDayMedia(tripId, dayId, item.id);
      if (!isSafeImageUrl(current.url) || current.url === url) {
        setFailed(true);
      } else {
        setUrl(current.url);
        setThumbnailUrl(current.thumbnailUrl);
      }
    } catch {
      setFailed(true);
    }
  }

  const playable = item.pending || isSafeImageUrl(url);
  const imageUri = item.pending ? item.url : isSafeImageUrl(thumbnailUrl) ? thumbnailUrl : url;
  const imageAvailable = item.pending || isSafeImageUrl(imageUri);
  return <View style={styles.card}>
    {item.kind === 'VOICE' ? <VoiceCard item={item} tripId={tripId} dayId={dayId} />
      : item.kind === 'IMAGE' && imageAvailable ? <Pressable accessibilityRole="button" accessibilityLabel="View story image"
      onPress={() => setZoomed(true)}>
      <Image source={{ uri: imageUri }} style={styles.image}
        resizeMode="cover" onError={() => { void refresh(); }} />
    </Pressable> : item.kind === 'VIDEO' && playable && !failed ? <View style={styles.videoFrame}>
      {Platform.OS === 'web' ? <video src={url} controls preload="metadata"
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        onError={() => { void refresh(); }} />
        : <Video source={{ uri: url }} style={styles.video} useNativeControls resizeMode={ResizeMode.CONTAIN}
          onError={() => { void refresh(); }} />}
    </View> : <View style={styles.unavailable}><Play size={24} color="#637084" />
      <Text style={styles.muted}>{item.kind === 'IMAGE' ? 'Image unavailable' : 'Video unavailable'}</Text></View>}
    <View style={styles.caption}>
      <Text style={styles.captionText}>{item.kind === 'IMAGE' ? 'Photo' : item.kind === 'VIDEO' ? 'Video' : 'Voice recording'}{item.pending ? ' · Ready to upload' : ''}</Text>
      {onRemove && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.kind.toLowerCase()} from story`}
        onPress={() => onRemove(item.id)} style={styles.remove}>
        <Trash2 size={17} color="#a52236" /><Text style={styles.removeText}>Remove</Text>
      </Pressable>}
      {onMove && <Pressable accessibilityRole="button" accessibilityLabel="Move media to cursor"
        onPress={() => onMove(item.id)} style={styles.remove}>
        <Text style={styles.actionText}>Move to cursor</Text>
      </Pressable>}
    </View>
    {item.kind === 'IMAGE' && <Modal visible={zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close story image" onPress={() => setZoomed(false)}
          style={styles.close}><X size={22} color="#202632" /></Pressable>
        <Image source={{ uri: url }} style={styles.zoomImage} resizeMode="contain" />
      </View>
    </Modal>}
  </View>;
}

function VoiceCard({ item, tripId, dayId }: { item: StoryMediaItem; tripId: string; dayId?: string }) {
  const player = useAudioPlayer(null, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0);
  }, [player, status.didJustFinish]);

  async function toggle() {
    if (loading) return;
    if (status.playing) {
      player.pause();
      return;
    }
    if (Platform.OS === 'ios' && item.contentType === 'audio/webm') {
      setError('This recording format is unavailable on this device.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const url = item.pending ? item.url
        : dayId ? (await journalApi.getDayMedia(tripId, dayId, item.id)).url : null;
      if (!url || (!item.pending && !isSafeImageUrl(url))) throw new Error('Invalid recording link');
      player.replace({ uri: url });
      player.play();
    } catch {
      setError('Could not play this recording. Try again.');
    } finally {
      setLoading(false);
    }
  }

  const duration = item.durationSeconds ?? 0;
  return <View style={styles.voice}>
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause recording' : 'Play recording'}
      disabled={loading} onPress={() => { void toggle(); }} style={styles.voiceButton}>
      {status.playing ? <Pause size={21} color="#fff" /> : <Play size={21} color="#fff" />}
    </Pressable>
    <View style={styles.voiceDetails}>
      <Text style={styles.voiceTitle}>{loading ? 'Loading recording…' : 'Listen to this moment'}</Text>
      <Text style={styles.muted}>{Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.voiceError}>{error}</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 12, marginTop: 12 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 44, paddingHorizontal: 15, borderRadius: 22, backgroundColor: '#eaf2ff',
    flexDirection: 'row', alignItems: 'center', gap: 7 }, actionText: { color: '#0053c5', fontWeight: '700' },
  card: { borderWidth: 1, borderColor: '#dce4ec', borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' },
  image: { width: '100%', height: 210, backgroundColor: '#eaf2ff' },
  videoFrame: { width: '100%', height: 220, backgroundColor: '#17283f' },
  video: { width: '100%', height: '100%' },
  unavailable: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 8 },
  muted: { color: '#637084' }, caption: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  captionText: { color: '#354257', fontWeight: '700' },
  remove: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5 },
  removeText: { color: '#a52236', fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: '#17283fee', padding: 18, justifyContent: 'center' },
  close: { position: 'absolute', top: 28, right: 20, zIndex: 2, width: 44, height: 44,
    borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  zoomImage: { width: '100%', height: '85%' },
  storyText: { color: '#354257', fontSize: 16, lineHeight: 27 },
  voice: { minHeight: 78, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  voiceButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#0065EB',
    alignItems: 'center', justifyContent: 'center' },
  voiceDetails: { flex: 1, gap: 3 }, voiceTitle: { color: '#263447', fontWeight: '700' },
  voiceError: { color: '#a52236', fontSize: 12 },
});
