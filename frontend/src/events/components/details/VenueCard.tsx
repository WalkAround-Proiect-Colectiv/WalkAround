import { Pressable, StyleSheet, View } from 'react-native';
import { Building2, ExternalLink } from 'lucide-react-native';
import type { Venue } from '../../api/events';
import { formatRating } from '../../details';
import { isSafeLink } from '../../format';
import { Text } from '../../../theme/typography';
import { colors, MIN_TOUCH, radii, shadows } from '../../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;
const MUTED = colors.ink2;

export interface VenueCardProps {
  venue: Venue | null;
  onOpenLink(url: string): void;
}

export default function VenueCard({ venue, onOpenLink }: VenueCardProps) {
  if (!venue) {
    return null;
  }
  const ratingLabel = formatRating(venue.rating, venue.reviewCount);
  const safeVenueUrl = isSafeLink(venue.url) ? venue.url : null;

  if (!venue.name && !ratingLabel && !safeVenueUrl) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Building2 size={18} color={BLUE} />
        <View style={styles.infoBlock}>
          {venue.name && <Text style={styles.venueName}>{venue.name}</Text>}
          {ratingLabel && <Text style={styles.ratingText}>{ratingLabel}</Text>}
        </View>
      </View>

      {safeVenueUrl && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Visit ${venue.name || 'venue'} website`}
          onPress={() => onOpenLink(safeVenueUrl)}
          style={styles.venueLink}
        >
          <ExternalLink size={15} color={BLUE} />
          <Text style={styles.venueLinkText}>Venue website</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.tint5,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 10,
    boxShadow: shadows.s1,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoBlock: { flex: 1, gap: 2 },
  venueName: { color: INK, fontSize: 16, fontWeight: '700' },
  ratingText: { color: MUTED, fontSize: 14, fontWeight: '600' },
  venueLink: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  venueLinkText: { color: BLUE, fontSize: 14.5, fontWeight: '700' },
});
