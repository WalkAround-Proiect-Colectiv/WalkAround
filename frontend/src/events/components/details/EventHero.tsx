import { Image, StyleSheet, View } from 'react-native';
import { CalendarDays, Clock } from 'lucide-react-native';
import { isSafeLink } from '../../format';
import { Text } from '../../../theme/typography';
import { colors, fonts, radii, rooms } from '../../../theme/tokens';

export interface EventHeroProps {
  title: string;
  imageUrl: string | null;
  past: boolean;
}

export default function EventHero({ title, imageUrl, past }: EventHeroProps) {
  return (
    <View style={styles.container}>
      {isSafeLink(imageUrl) ? (
        <Image source={{ uri: imageUrl }} style={styles.image} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.image, styles.placeholder]}>
          <CalendarDays size={40} color={rooms.explore.stamp} />
        </View>
      )}
      {past && (
        <View style={styles.pastBadge}>
          <Clock size={14} color={colors.ink2} />
          <Text style={styles.pastBadgeText}>Past event</Text>
        </View>
      )}
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  image: { width: '100%', height: 230, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.tint1 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  pastBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
  },
  pastBadgeText: { color: colors.ink, fontSize: 12.5, fontWeight: '700' },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
});
