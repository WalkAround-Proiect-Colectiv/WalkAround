import { StyleSheet, View } from 'react-native';
import { CalendarDays, MapPin } from 'lucide-react-native';
import { formatEventDate } from '../../format';
import { Text } from '../../../theme/typography';
import { colors, radii, shadows } from '../../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;
const MUTED = colors.ink2;

export interface EventMetaProps {
  startsAt: string;
  allDay: boolean;
  whenText: string | null;
  venueName: string | null;
  address: string | null;
}

export default function EventMeta({
  startsAt,
  allDay,
  whenText,
  venueName,
  address,
}: EventMetaProps) {
  const formattedDate = formatEventDate(startsAt, allDay);
  const dateDisplay = formattedDate || whenText || '';
  const locationParts = [
    venueName,
    address && address !== venueName ? address : null,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));
  const locationDisplay = locationParts.join(' · ');

  return (
    <View style={styles.card}>
      {Boolean(dateDisplay) && (
        <View style={styles.row}>
          <CalendarDays size={18} color={BLUE} />
          <View style={styles.textBlock}>
            <Text style={styles.primaryText}>{dateDisplay}</Text>
            {whenText && whenText !== dateDisplay && (
              <Text style={styles.secondaryText}>{whenText}</Text>
            )}
          </View>
        </View>
      )}

      {Boolean(locationDisplay) && (
        <View style={styles.row}>
          <MapPin size={18} color={BLUE} />
          <View style={styles.textBlock}>
            <Text style={styles.primaryText}>{locationDisplay}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.tint3,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 16,
    boxShadow: shadows.s1,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  textBlock: { flex: 1, gap: 4 },
  primaryText: { color: INK, fontSize: 15.5, fontWeight: '600', lineHeight: 22 },
  secondaryText: { color: MUTED, fontSize: 14 },
});
