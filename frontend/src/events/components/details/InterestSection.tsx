import { Pressable, StyleSheet, View } from 'react-native';
import { Bell, Heart } from 'lucide-react-native';
import type { InterestState } from '../../api/events';
import { REMINDER_OPTIONS } from '../../format';
import { Text } from '../../../theme/typography';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;
const MUTED = colors.ink2;

export interface InterestSectionProps {
  past: boolean;
  interest: InterestState | null;
  saving: boolean;
  onToggleInterest(): void;
  onSetReminder(minutes: number | null): void;
}

export default function InterestSection({
  past,
  interest,
  saving,
  onToggleInterest,
  onSetReminder,
}: InterestSectionProps) {
  if (past) {
    return null;
  }
  const interested = Boolean(interest);
  const reminder = interest?.remindBeforeMinutes ?? null;

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        disabled={saving}
        accessibilityState={{ selected: interested, busy: saving }}
        onPress={onToggleInterest}
        style={[styles.primary, interested && styles.primaryOn, saving && styles.dim]}
      >
        <Heart
          size={18}
          color={interested ? colors.routeStrong : colors.white}
          fill={interested ? colors.routeStrong : 'transparent'}
        />
        <Text style={[styles.primaryText, interested && styles.primaryTextOn]}>
          {interested ? 'Interested · tap to remove' : 'Mark as interested'}
        </Text>
      </Pressable>

      {interested && (
        <View style={styles.reminderBox}>
          <View style={styles.row}>
            <Bell size={16} color={BLUE} />
            <Text style={styles.reminderTitle}>Remind me</Text>
          </View>
          <View style={styles.chips}>
            {REMINDER_OPTIONS.map(option => {
              const selected = option.minutes === reminder;
              return (
                <Pressable
                  key={option.label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: saving }}
                  disabled={saving || selected}
                  onPress={() => onSetReminder(option.minutes)}
                  style={[styles.chip, selected && styles.chipOn]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>
            Reminders appear inside WalkAround while the app is open.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  primary: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: BLUE,
    borderRadius: radii.pill,
    paddingVertical: 13,
    paddingHorizontal: 24,
    boxShadow: shadows.float,
  },
  primaryOn: { backgroundColor: colors.routeSoft, boxShadow: shadows.s1 },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  primaryTextOn: { color: colors.routeStrong },
  dim: { opacity: 0.6 },
  reminderBox: {
    backgroundColor: colors.tint4,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 12,
    boxShadow: shadows.s1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reminderTitle: { color: INK, fontFamily: fonts.display, fontSize: 20, lineHeight: 26 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink },
  chipText: { color: INK, fontWeight: '700', fontSize: 14.5 },
  chipTextOn: { color: colors.white },
  hint: { color: MUTED, fontSize: 13 },
});
