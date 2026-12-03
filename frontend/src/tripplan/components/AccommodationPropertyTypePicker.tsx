import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, X } from 'lucide-react-native';
import type { AccommodationPropertyType } from '../api/tripPlanning';

const OPTIONS: { value: AccommodationPropertyType; label: string }[] = [
  { value: 'BEACH_HOTEL', label: 'Beach hotel' },
  { value: 'BOUTIQUE_HOTEL', label: 'Boutique hotel' },
  { value: 'HOSTEL', label: 'Hostel' },
  { value: 'INN', label: 'Inn' },
  { value: 'MOTEL', label: 'Motel' },
  { value: 'RESORT', label: 'Resort' },
  { value: 'SPA_HOTEL', label: 'Spa hotel' },
  { value: 'BED_AND_BREAKFAST', label: 'Bed and breakfast' },
  { value: 'APARTMENT_HOTEL', label: 'Apartment hotel' },
  { value: 'OTHER', label: 'Other hotel type' },
  { value: 'MINSHUKU', label: 'Minshuku' },
  { value: 'JAPANESE_BUSINESS_HOTEL', label: 'Japanese business hotel' },
  { value: 'RYOKAN', label: 'Ryokan' },
];

export default function AccommodationPropertyTypePicker({ value, onChange }: {
  value: AccommodationPropertyType[];
  onChange(value: AccommodationPropertyType[]): void;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabels = OPTIONS.filter(option => value.includes(option.value))
    .map(option => option.label);
  const selectionLabel = selectedLabels.length === 0 ? 'Any hotel type' : selectedLabels.join(', ');

  const toggle = (type: AccommodationPropertyType) => {
    onChange(value.includes(type) ? value.filter(selected => selected !== type) : [...value, type]);
  };

  return <View style={styles.field}>
    <Text style={styles.label}>Property type</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`Property types: ${selectionLabel}`}
      onPress={() => setOpen(true)} style={styles.trigger}>
      <Text numberOfLines={1} style={styles.triggerText}>{selectionLabel}</Text>
      <ChevronDown size={18} color="#0065EB" />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close property type picker"
          onPress={() => setOpen(false)} style={styles.backdrop} />
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Choose property types</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close property type picker"
              onPress={() => setOpen(false)} hitSlop={8}>
              <X size={20} color="#526173" />
            </Pressable>
          </View>
          <Text style={styles.hint}>Select one or more types</Text>
          <ScrollView contentContainerStyle={styles.options}>
            {OPTIONS.map(option => <Pressable key={option.value} accessibilityRole="checkbox"
              accessibilityState={{ checked: value.includes(option.value) }}
              onPress={() => toggle(option.value)}
              style={[styles.option, value.includes(option.value) && styles.optionSelected]}>
              <Text style={[styles.optionText, value.includes(option.value) && styles.optionTextSelected]}>
                {option.label}
              </Text>
              {value.includes(option.value) && <Check size={18} color="#0065EB" />}
            </Pressable>)}
          </ScrollView>
          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={() => onChange([])}>
              <Text style={styles.clearText}>Clear all</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.doneButton}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: '#202632', fontSize: 13, fontWeight: '700' },
  trigger: { minHeight: 48, borderWidth: 1, borderColor: '#DBE3ED', borderRadius: 13,
    backgroundColor: '#fff', paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  triggerText: { color: '#202632', fontSize: 14, flex: 1 },
  overlay: { flex: 1, justifyContent: 'center', padding: 18 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20, 32, 52, 0.56)' },
  card: { backgroundColor: '#fff', borderRadius: 18, maxHeight: '80%', overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 17,
    borderBottomWidth: 1, borderBottomColor: '#E8EDF3' },
  title: { color: '#202632', fontSize: 17, fontWeight: '800' },
  hint: { color: '#526173', fontSize: 13, paddingHorizontal: 17, paddingTop: 12 },
  options: { padding: 10 },
  option: { minHeight: 45, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center' },
  optionSelected: { backgroundColor: '#EEF4FF' },
  optionText: { color: '#3E495A', fontSize: 14 },
  optionTextSelected: { color: '#0065EB', fontWeight: '700' },
  footer: { padding: 14, borderTopWidth: 1, borderTopColor: '#E8EDF3', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between' },
  clearText: { color: '#526173', fontSize: 14, fontWeight: '700' },
  doneButton: { backgroundColor: '#0065EB', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 11 },
  doneText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
