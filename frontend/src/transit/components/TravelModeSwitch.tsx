import { BusFront, Footprints } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TravelMode } from '../types';

const OPTIONS = [
  { mode: 'walk', label: 'Walk', icon: Footprints },
  { mode: 'transit', label: 'Public transport', icon: BusFront },
] as const;

export default function TravelModeSwitch({ value, onChange }: { value: TravelMode; onChange(mode: TravelMode): void }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {OPTIONS.map(({ mode, label, icon: Icon }) => {
        const active = value === mode;
        return (
          <Pressable key={mode} accessibilityRole="radio" aria-checked={active} accessibilityLabel={label}
                     onPress={() => onChange(mode)} style={[styles.option, active && styles.active]}>
            <Icon size={16} color={active ? '#ffffff' : '#363d47'} />
            <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: '#eef2f6', marginBottom: 10 },
  option: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 9 },
  active: { backgroundColor: '#0065EB' },
  label: { fontSize: 13, fontWeight: '600', color: '#363d47' },
  activeLabel: { color: '#ffffff' },
});
