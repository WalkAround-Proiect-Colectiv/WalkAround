import { StyleSheet, View } from 'react-native';
import { Building2, MapPin, Trees } from 'lucide-react-native';
import type { ActivityRecommendationItem } from '../recommendations.types';
import { Text } from '../../theme/typography';
import { colors, radii, shadows } from '../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;

export interface ActivityCardProps {
  item: ActivityRecommendationItem;
}

export function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function ActivityCard({ item }: ActivityCardProps) {
  const distanceLabel = formatDistance(item.distanceMeters);
  const environmentLabel = item.indoor ? 'Indoor' : 'Outdoor';

  return (
    <View
      accessibilityLabel={`${item.name}, ${item.categoryDisplayName}, ${environmentLabel}, ${distanceLabel} away`}
      style={styles.card}
    >
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, item.indoor ? styles.indoorBox : styles.outdoorBox]}>
          <MapPin size={20} color={BLUE} />
        </View>
        <View style={styles.titleColumn}>
          <View style={styles.badgesRow}>
            <View style={styles.categoryChip}>
              <Text style={styles.categoryChipText}>{item.categoryDisplayName}</Text>
            </View>
            <View
              style={[
                styles.environmentBadge,
                item.indoor ? styles.indoorBadge : styles.outdoorBadge,
              ]}
            >
              {item.indoor ? (
                <Building2 size={13} color={colors.ink} />
              ) : (
                <Trees size={13} color={colors.safeInk} />
              )}
              <Text
                style={[
                  styles.environmentBadgeText,
                  item.indoor ? styles.indoorBadgeText : styles.outdoorBadgeText,
                ]}
              >
                {environmentLabel}
              </Text>
            </View>
            <Text style={styles.distance}>{distanceLabel}</Text>
          </View>
          <Text style={styles.name}>{item.name}</Text>
        </View>
      </View>

      <Text style={styles.reason}>{item.reason}</Text>

      {item.address && <Text style={styles.meta}>{item.address}</Text>}
      {item.openingHours && <Text style={styles.meta}>Hours: {item.openingHours}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 12,
    boxShadow: shadows.s1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indoorBox: {
    backgroundColor: colors.tint3,
  },
  outdoorBox: {
    backgroundColor: colors.tint2,
  },
  titleColumn: {
    flex: 1,
    gap: 8,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
  },
  categoryChipText: {
    color: BLUE,
    fontSize: 12,
    fontWeight: '800',
  },
  environmentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  indoorBadge: {
    backgroundColor: colors.tint3,
  },
  outdoorBadge: {
    backgroundColor: colors.safeBg,
  },
  environmentBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  indoorBadgeText: {
    color: colors.ink,
  },
  outdoorBadgeText: {
    color: colors.safeInk,
  },
  distance: {
    marginLeft: 'auto',
    color: colors.ink2,
    fontSize: 13,
    fontWeight: '700',
  },
  name: {
    color: INK,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
  },
  reason: {
    color: colors.ink2,
    fontSize: 14.5,
    lineHeight: 21,
  },
  meta: {
    color: colors.ink2,
    fontSize: 13,
  },
});
