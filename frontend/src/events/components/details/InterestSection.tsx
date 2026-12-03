import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Heart } from 'lucide-react-native';
import type { InterestState } from '../../api/events';

const BLUE = '#0065EB';

export interface InterestSectionProps {
  past: boolean;
  interest: InterestState | null;
  saving: boolean;
  onToggleInterest(): void;
  onOpenCalendar(): void;
}

export default function InterestSection({
  past,
  interest,
  saving,
  onToggleInterest,
  onOpenCalendar,
}: InterestSectionProps) {
  if (past) {
    return null;
  }
  const interested = Boolean(interest);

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
          color={interested ? '#e0245e' : '#fff'}
          fill={interested ? '#e0245e' : 'transparent'}
        />
        <Text style={[styles.primaryText, interested && styles.primaryTextOn]}>
          {interested ? 'Interested · tap to remove' : 'Mark as interested'}
        </Text>
      </Pressable>

      {interested && (
        <Pressable accessibilityRole="button" disabled={saving}
          accessibilityState={{ busy: saving }} onPress={onOpenCalendar}>
          <Text style={styles.hint}>Set reminders for this event in Calendar →</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  primary: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  primaryOn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#f3b6c8' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  primaryTextOn: { color: '#b0154a' },
  dim: { opacity: 0.6 },
  hint: { color: BLUE, fontSize: 13, fontWeight: '600' },
});
