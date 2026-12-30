import { Modal, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../theme/tokens';
import { Text } from '../theme/typography';
import type { EventTypeFilter, PoiFilter } from './filters';

type Props = {
  visible: boolean;
  poiFilter: PoiFilter;
  eventType: EventTypeFilter;
  signedIn: boolean;
  onChange(poi: PoiFilter, event: EventTypeFilter): void;
  onClose(): void;
};

export default function PoiFilters({ visible, poiFilter, eventType, signedIn, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  function option(label: string, selected: boolean, onPress: () => void) {
    return <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: selected }} aria-checked={selected}
      onPress={onPress} style={[styles.option, selected && styles.selected]}>
      <Text style={[styles.optionText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>;
  }

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={[styles.overlay, { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.panel} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Map filters</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close map filters" onPress={onClose} style={styles.close}><X size={22} color={colors.ink} strokeWidth={2.2} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.label}>Show on map</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Points of interest" style={styles.options}>
            {([['all', 'Show all'], ['events', 'Events'], ['attractions', 'Tourist attractions']] as const).map(([value, label]) =>
              option(label, poiFilter === value, () => onChange(value, value === 'all' ? 'all' : eventType)))}
          </View>
          {poiFilter !== 'attractions' && <>
            <Text style={styles.label}>Event type</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Event type" style={styles.options}>
              {([['all', 'All types'], ['CULTURAL', 'Cultural'], ['SPORTS', 'Sports'], ['OTHER', 'Other']] as const).map(([value, label]) =>
                option(label, eventType === value, () => onChange(poiFilter, value)))}
            </View>
            <Text style={styles.hint}>Types are inferred from event titles and descriptions. Unclassified events appear under Other.</Text>
            {!signedIn && <Text style={styles.hint}>Sign in to see nearby events.</Text>}
          </>}
          {poiFilter === 'attractions' && <Text style={styles.hint}>Tourism and cultural places, including museums and theatres. Zoom in to see individual places.</Text>}
          <Pressable accessibilityRole="button" onPress={() => onChange('all', 'all')} style={styles.option}><Text style={styles.optionText}>Reset filters</Text></Pressable>
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.done}><Text style={styles.selectedText}>Done</Text></Pressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  panel: { width: '100%', maxWidth: 440, maxHeight: '100%', backgroundColor: colors.bg, borderRadius: radii.sheet, borderCurve: 'continuous', padding: 24, boxShadow: shadows.s3 } as ViewStyle,
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink },
  close: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 14 },
  label: { fontSize: 16, fontWeight: '700', color: colors.ink },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: radii.pill, backgroundColor: colors.surface, boxShadow: shadows.s1 } as ViewStyle,
  optionText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  selected: { backgroundColor: colors.ink },
  selectedText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  hint: { color: colors.ink2, fontSize: 13, lineHeight: 20 },
  done: { marginTop: 16, minHeight: 54, borderRadius: radii.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
