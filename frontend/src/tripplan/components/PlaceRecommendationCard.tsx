import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { ExternalLink, MapPin, Star } from 'lucide-react-native';
import type { PlaceRecommendation } from '../api/tripPlanning';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

const BLUE = colors.primary;
const INK = colors.ink;

function safeHttpsUrl(value: string | null): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password ||
        url.search.toLowerCase().includes('api_key')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export default function PlaceRecommendationCard({ place }: { place: PlaceRecommendation }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const imageUrl = safeHttpsUrl(place.imageUrl);
  const websiteUrl = safeHttpsUrl(place.websiteUrl);
  const mapsUrl = safeHttpsUrl(place.mapsUrl);
  const map = mapsUrl ? new URL(mapsUrl) : null;
  const safeMapsUrl = map?.hostname === 'www.google.com' && map.pathname.startsWith('/maps/search/')
    ? mapsUrl : null;

  async function openLink(url: string) {
    try {
      await Linking.openURL(url);
      setLinkError(null);
    } catch {
      setLinkError('Could not open this link. Please try again.');
    }
  }

  return <View style={styles.card}>
    {imageUrl && !imageFailed && <Image accessibilityLabel={place.name} source={{ uri: imageUrl }}
      onError={() => setImageFailed(true)} resizeMode="cover" style={styles.image} />}
    <View style={styles.content}>
      <View style={styles.heading}>
        <View style={styles.icon}><MapPin size={19} color={BLUE} /></View>
        <View style={styles.headingText}>
          {place.category && <Text style={styles.category}>{place.category.toUpperCase()}</Text>}
          <Text style={styles.name}>{place.name}</Text>
        </View>
      </View>

      {place.rating != null && <View style={styles.ratingRow}>
        <Star size={16} color={colors.warnInk} fill={colors.tint4} />
        <Text style={styles.rating}>{Number(place.rating).toFixed(1)}</Text>
        {place.reviews != null && <Text style={styles.muted}>({place.reviews.toLocaleString()} reviews)</Text>}
      </View>}
      {place.address && <Text style={styles.address}>{place.address}</Text>}
      {place.description && <Text style={styles.description}>{place.description}</Text>}

      <View style={styles.actions}>
        {safeMapsUrl && <Pressable accessibilityRole="link" accessibilityLabel={`View ${place.name} on Google Maps`}
          onPress={() => openLink(safeMapsUrl)} style={styles.mapButton}>
          <MapPin size={16} color={colors.onPrimary} />
          <Text style={styles.mapButtonText}>View on map</Text>
          <ExternalLink size={14} color={colors.onPrimary} />
        </Pressable>}
        {websiteUrl && <Pressable accessibilityRole="link" accessibilityLabel={`Visit ${place.name} website`}
          onPress={() => openLink(websiteUrl)} style={styles.websiteButton}>
          <Text style={styles.websiteButtonText}>Website</Text>
          <ExternalLink size={14} color={BLUE} />
        </Pressable>}
      </View>
      {linkError && <Text accessibilityRole="alert" style={styles.error}>{linkError}</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', overflow: 'hidden', boxShadow: shadows.s1 },
  image: { width: '100%', height: 168, backgroundColor: colors.tint3 },
  content: { padding: 20, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 15, borderCurve: 'continuous', backgroundColor: colors.tint1, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1, gap: 3 },
  category: { color: colors.ink, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  name: { color: INK, fontSize: 18, lineHeight: 23, fontWeight: '800' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rating: { color: INK, fontSize: 14, fontWeight: '800' },
  muted: { color: colors.ink3, fontSize: 12.5 },
  address: { color: colors.ink2, fontSize: 13, lineHeight: 19 },
  description: { color: colors.ink2, fontSize: 13, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  mapButton: { minHeight: 44, borderRadius: radii.pill, backgroundColor: BLUE, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16 },
  mapButtonText: { color: colors.onPrimary, fontSize: 13, fontWeight: '800' },
  websiteButton: { minHeight: 44, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.lineStrong, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16 },
  websiteButtonText: { color: BLUE, fontSize: 13, fontWeight: '800' },
  error: { color: colors.danger, fontSize: 12.5 },
});
