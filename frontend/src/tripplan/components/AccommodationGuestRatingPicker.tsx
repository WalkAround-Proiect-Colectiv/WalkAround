import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AccommodationGuestRating } from '../api/tripPlanning';

const OPTIONS: { value: AccommodationGuestRating | null; label: string }[] = [
  { value: null, label: 'Any' },
  { value: 'AT_LEAST_3_5', label: '3.5+' },
  { value: 'AT_LEAST_4_0', label: '4.0+' },
  { value: 'AT_LEAST_4_5', label: '4.5+' },
];

export default function AccommodationGuestRatingPicker({ value, onChange }: {
  value: AccommodationGuestRating | null;
  onChange(value: AccommodationGuestRating | null): void;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>Minimum guest rating</Text>
    <View style={styles.options}>
      {OPTIONS.map(option => <Pressable key={option.value ?? 'any'} accessibilityRole="radio"
        accessibilityState={{ selected: option.value === value }}
        onPress={() => onChange(option.value)}
        style={[styles.option, option.value === value && styles.selected]}>
        <Text style={[styles.optionText, option.value === value && styles.selectedText]}>
          {option.label}
        </Text>
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: '#202632', fontSize: 13, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minWidth: 64, minHeight: 44, paddingHorizontal: 12, borderWidth: 1,
    borderColor: '#DBE3ED', borderRadius: 12, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center' },
  selected: { borderColor: '#0065EB', backgroundColor: '#EEF4FF' },
  optionText: { color: '#526173', fontSize: 14, fontWeight: '700' },
  selectedText: { color: '#0065EB' },
});
