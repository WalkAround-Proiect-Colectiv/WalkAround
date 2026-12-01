import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { environment } from '../config/environment';
import { authenticatedFetch } from '../login/api/session';

const OSM_POI_ID = /^osm:[nwr]\/[1-9][0-9]{0,18}$/;

export type PoiPhoto = {
  thumbnailUrl: string;
  fullUrl: string;
  caption: string | null;
  source: string | null;
  sourceUrl: string | null;
};

export type PoiDetailsData = {
  openingHours: string | null;
  description: string | null;
  descriptionSource: string | null;
  descriptionUrl: string | null;
  photos: PoiPhoto[];
};

const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;

const httpsUrl = (value: unknown) => {
  const url = text(value);
  return url?.startsWith('https://') ? url : null;
};

function readPhotos(value: unknown): PoiPhoto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const photo = (item ?? {}) as Record<string, unknown>;
    const thumbnailUrl = httpsUrl(photo.thumbnailUrl);
    if (!thumbnailUrl) return [];
    return [{
      thumbnailUrl,
      fullUrl: httpsUrl(photo.fullUrl) ?? thumbnailUrl,
      caption: text(photo.caption),
      source: text(photo.source),
      sourceUrl: httpsUrl(photo.sourceUrl),
    }];
  });
}

export async function fetchPoiDetails(poiId: string, signal?: AbortSignal): Promise<PoiDetailsData | null> {
  if (!OSM_POI_ID.test(poiId)) return null;
  const params = new URLSearchParams({ id: poiId });
  const response = await authenticatedFetch(`${environment.apiBaseUrl}/api/places/details?${params.toString()}`, { signal });
  if (!response.ok) return null;
  const result = await response.json() as Record<string, unknown>;
  return {
    openingHours: text(result.openingHours),
    description: text(result.description),
    descriptionSource: text(result.descriptionSource),
    descriptionUrl: httpsUrl(result.descriptionUrl),
    photos: readPhotos(result.photos),
  };
}

function Credit({ label, url, style }: { label: string; url: string | null; style: object }) {
  return <Text
    style={[style, url ? styles.link : null]}
    accessibilityRole={url ? 'link' : undefined}
    onPress={url ? () => { void Linking.openURL(url); } : undefined}
  >{label}</Text>;
}

/**
 * Full-screen view of the POI photos, starting at `startIndex`. Previous/Next page through them. Each photo
 * loads its larger version and falls back to the thumbnail if that fails.
 */
function PhotoViewer({ photos, startIndex, onClose }: { photos: PoiPhoto[]; startIndex: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(startIndex);
  const [useThumbnail, setUseThumbnail] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const photo = photos[index];
  const go = (next: number) => {
    setIndex((next + photos.length) % photos.length);
    setUseThumbnail(false);
    setLoaded(false);
  };
  const several = photos.length > 1;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.viewerBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close photo" />
      <View style={styles.viewer} accessibilityViewIsModal>
        <View style={styles.viewerTop}>
          {several && <Text style={styles.viewerCounter}>{index + 1}/{photos.length}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={onClose} style={styles.viewerButton}>
            <X size={22} color="#ffffff" />
          </Pressable>
        </View>
        <View style={styles.viewerRow}>
          {several && <Pressable accessibilityRole="button" accessibilityLabel="Previous photo" onPress={() => go(index - 1)}
            style={styles.viewerButton}>
            <ChevronLeft size={28} color="#ffffff" />
          </Pressable>}
          <View style={{
            width: Math.min(900, width - (several ? 120 : 32)), height: height * 0.7,
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Image
              key={`${index}:${useThumbnail}`}
              source={{ uri: useThumbnail ? photo.thumbnailUrl : photo.fullUrl }}
              style={styles.viewerImage}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              accessibilityLabel={photo.caption ?? undefined}
              onLoad={() => setLoaded(true)}
              onError={() => { if (!useThumbnail) setUseThumbnail(true); }}
            />
            {!loaded && <ActivityIndicator color="#ffffff" accessibilityLabel="Loading photo" style={styles.viewerSpinner} />}
          </View>
          {several && <Pressable accessibilityRole="button" accessibilityLabel="Next photo" onPress={() => go(index + 1)}
            style={styles.viewerButton}>
            <ChevronRight size={28} color="#ffffff" />
          </Pressable>}
        </View>
        {!!photo.caption && <Text style={styles.viewerCaption}>{photo.caption}</Text>}
        {!!photo.source && <Credit label={`Photo: ${photo.source}`} url={photo.sourceUrl} style={styles.viewerCredit} />}
      </View>
    </View>
  </Modal>;
}

/** Shows the photos, description and opening hours of an OpenStreetMap POI; renders nothing when none is known. */
export default function PoiDetails({ poiId }: { poiId: string }) {
  const [details, setDetails] = useState<PoiDetailsData | null>(null);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(new Set());
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setDetails(null);
    setFailedPhotos(new Set());
    setViewerIndex(null);
    fetchPoiDetails(poiId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setDetails(value); })
      .catch(() => { /* details are optional; hide them on any failure */ });
    return () => controller.abort();
  }, [poiId]);

  if (!details) return null;
  const photos = details.photos.filter(photo => !failedPhotos.has(photo.thumbnailUrl));
  const { description, descriptionSource, descriptionUrl, openingHours } = details;
  if (!description && !openingHours && !photos.length) return null;
  const credit = photos[0]?.source;
  return <View>
    {viewerIndex !== null && photos.length > 0 && <PhotoViewer photos={photos}
      startIndex={Math.min(viewerIndex, photos.length - 1)} onClose={() => setViewerIndex(null)} />}
    {photos.length > 0 && <View style={styles.section}>
      <ScrollView horizontal showsHorizontalScrollIndicator={photos.length > 1} contentContainerStyle={styles.strip}>
        {photos.map((photo, index) => <Pressable key={photo.thumbnailUrl} accessibilityRole="imagebutton"
          accessibilityLabel={photo.caption ? `Open photo: ${photo.caption}` : `Open photo ${index + 1}`}
          onPress={() => setViewerIndex(index)}>
          <Image
            source={{ uri: photo.thumbnailUrl }}
            style={styles.image}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
            onError={() => setFailedPhotos(current => new Set(current).add(photo.thumbnailUrl))}
          />
        </Pressable>)}
      </ScrollView>
      {!!credit && <Text style={styles.source}>
        {photos.length > 1 ? `${photos.length} photos from ${credit}` : `Photo: ${credit}`} · tap to enlarge
      </Text>}
    </View>}
    {!!description && <View style={styles.section}>
      <Text style={styles.description}>{description}</Text>
      {!!descriptionSource && <Credit label={`Source: ${descriptionSource}`} url={descriptionUrl} style={styles.source} />}
    </View>}
    {!!openingHours && <View style={styles.section}>
      <Text style={styles.label}>Opening hours</Text>
      {openingHours.split(';').map(part => part.trim()).filter(Boolean).map((part, index) =>
        <Text key={index} style={styles.line}>{part}</Text>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 6, marginBottom: 4 },
  strip: { gap: 8 },
  // Squares that show each whole image (photo or logo) without cropping or stretching it; tap to enlarge.
  image: { width: 160, height: 160, borderRadius: 8, backgroundColor: '#f3f4f6' },
  description: { color: '#1f2933', fontSize: 13, lineHeight: 19 },
  source: { color: '#626b78', fontSize: 11, marginTop: 2 },
  link: { textDecorationLine: 'underline' },
  label: { color: '#1f2933', fontSize: 13, fontWeight: '600', marginBottom: 2 },
  line: { color: '#626b78', fontSize: 12, lineHeight: 18 },
  viewerBackdrop: { flex: 1, backgroundColor: 'rgba(10, 14, 20, 0.92)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  viewer: { alignItems: 'center', gap: 10 },
  viewerTop: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  viewerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewerButton: { padding: 8 },
  viewerCounter: { color: '#c3cad4', fontSize: 14 },
  viewerImage: { width: '100%', height: '100%' },
  viewerSpinner: { position: 'absolute' },
  viewerCaption: { color: '#ffffff', fontSize: 14, textAlign: 'center', maxWidth: 700 },
  viewerCredit: { color: '#c3cad4', fontSize: 13 },
});
