import { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ImagePlus, Play, Trash2, Video as VideoIcon, X } from 'lucide-react-native';
import { ResizeMode, Video } from 'expo-av';
import { isSafeImageUrl, type JournalDayMedia } from './api';
import { journalApi } from './client';

export type StoryMediaItem = JournalDayMedia & { pending?: boolean };

export default function JournalStoryMedia({ tripId, dayId, items, editable, onAddImage, onAddVideo, onRemove }: {
  tripId: string;
  dayId?: string;
  items: StoryMediaItem[];
  editable?: boolean;
  onAddImage?(): void;
  onAddVideo?(): void;
  onRemove?(id: string): void;
}) {
  return <View style={styles.section}>
    {editable && <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add story image" onPress={onAddImage} style={styles.action}>
        <ImagePlus size={18} color="#0065EB" /><Text style={styles.actionText}>Add image</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Add story video" onPress={onAddVideo} style={styles.action}>
        <VideoIcon size={18} color="#0065EB" /><Text style={styles.actionText}>Add video</Text>
      </Pressable>
    </View>}
    {items.map(item => <MediaCard key={item.id} tripId={tripId} dayId={dayId} item={item}
      onRemove={editable ? onRemove : undefined} />)}
  </View>;
}

function MediaCard({ tripId, dayId, item, onRemove }: {
  tripId: string;
  dayId?: string;
  item: StoryMediaItem;
  onRemove?(id: string): void;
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
    {item.kind === 'IMAGE' && imageAvailable ? <Pressable accessibilityRole="button" accessibilityLabel="View story image"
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
      <Text style={styles.captionText}>{item.kind === 'IMAGE' ? 'Photo' : 'Video'}{item.pending ? ' · Ready to upload' : ''}</Text>
      {onRemove && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.kind.toLowerCase()} from story`}
        onPress={() => onRemove(item.id)} style={styles.remove}>
        <Trash2 size={17} color="#a52236" /><Text style={styles.removeText}>Remove</Text>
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
    alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  captionText: { color: '#354257', fontWeight: '700' },
  remove: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5 },
  removeText: { color: '#a52236', fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: '#17283fee', padding: 18, justifyContent: 'center' },
  close: { position: 'absolute', top: 28, right: 20, zIndex: 2, width: 44, height: 44,
    borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  zoomImage: { width: '100%', height: '85%' },
});
