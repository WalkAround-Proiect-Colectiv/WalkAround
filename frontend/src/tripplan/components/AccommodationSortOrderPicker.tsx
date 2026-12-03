import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AccommodationSortOrder } from '../api/tripPlanning';

const OPTIONS: { value: AccommodationSortOrder; label: string }[] = [
  { value: 'LOWEST_PRICE', label: 'Lowest price' },
  { value: 'HIGHEST_RATING', label: 'Highest rating' },
  { value: 'MOST_REVIEWED', label: 'Most reviewed' },
];

export default function AccommodationSortOrderPicker({ value, onChange }: {
  value: AccommodationSortOrder;
  onChange(value: AccommodationSortOrder): void;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>Sort stays by</Text>
    <View style={styles.options}>
      {OPTIONS.map(option => <Pressable key={option.value} accessibilityRole="radio"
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
  option: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1,
    borderColor: '#DBE3ED', borderRadius: 12, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center' },
  selected: { borderColor: '#0065EB', backgroundColor: '#EEF4FF' },
  optionText: { color: '#526173', fontSize: 14, fontWeight: '700' },
  selectedText: { color: '#0065EB' },
});
