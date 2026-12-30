import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Bell, CalendarDays, Heart, MapPin } from 'lucide-react-native';
import { formatEventDate, isSafeLink } from '../format';
import { Text } from '../../theme/typography';
import { colors, MIN_TOUCH, radii, rooms, shadows } from '../../theme/tokens';

export type EventCardItem = {
  key: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  venueName: string | null;
  address: string | null;
  thumbnailUrl: string | null;
  interested: boolean;
  remindBeforeMinutes: number | null;
};

export default function EventCard({ event, busy, onOpen, onToggleInterest }: {
  event: EventCardItem;
  busy: boolean;
  onOpen(): void;
  onToggleInterest(): void;
}) {
  const place = event.venueName ?? event.address;
  // The open and heart buttons are siblings: on web, a button inside a button is invalid HTML.
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${event.title}`} onPress={onOpen}
                 style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        {isSafeLink(event.thumbnailUrl)
          ? <Image source={{ uri: event.thumbnailUrl }} style={styles.thumb} accessibilityIgnoresInvertColors />
          : <View style={[styles.thumb, styles.thumbEmpty]}><CalendarDays size={26} color={rooms.explore.stamp} /></View>}
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
          <Text style={styles.date}>{formatEventDate(event.startsAt, event.allDay)}</Text>
          {place && <View style={styles.row}><MapPin size={14} color={colors.ink2} /><Text style={styles.meta} numberOfLines={1}>{place}</Text></View>}
          {event.remindBeforeMinutes !== null && (
            <View style={styles.row}><Bell size={14} color={colors.primary} /><Text style={styles.reminder}>Reminder on</Text></View>
          )}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy}
                 accessibilityLabel={event.interested ? `Remove ${event.title} from interested` : `Mark ${event.title} as interested`}
                 accessibilityState={{ selected: event.interested, busy }}
                 onPress={onToggleInterest} hitSlop={8}
                 style={[styles.heart, event.interested && styles.heartOn, busy && styles.pressed]}>
        <Heart size={22} color={event.interested ? colors.routeStrong : colors.ink2} fill={event.interested ? colors.routeStrong : 'transparent'} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', gap: 10, padding: 12, borderRadius: radii.card, borderCurve: 'continuous',
    backgroundColor: colors.surface, alignItems: 'center', boxShadow: shadows.s1,
  },
  open: { flex: 1, flexDirection: 'row', gap: 14, alignItems: 'center', minWidth: 0 },
  pressed: { opacity: 0.6 },
  thumb: { width: 84, height: 84, borderRadius: radii.photo, borderCurve: 'continuous', backgroundColor: colors.tint1 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 4, minWidth: 0 },
  title: { color: colors.ink, fontSize: 16, lineHeight: 21, fontWeight: '700' },
  date: { color: colors.primary, fontSize: 13.5, fontWeight: '700' },
  meta: { color: colors.ink2, fontSize: 13.5, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reminder: { color: colors.primary, fontSize: 12.5, fontWeight: '700' },
  heart: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  heartOn: { backgroundColor: colors.routeSoft },
});
