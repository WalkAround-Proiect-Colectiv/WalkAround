import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { POI_OPTIONS, visiblePoiOptions, type EventTypeFilter, type PoiFilter } from './filters';

type Props = {
  visible: boolean;
  /** Selected filters; an empty list shows everything. */
  poiFilter: PoiFilter[];
  eventType: EventTypeFilter;
  onChange(poi: PoiFilter[], event: EventTypeFilter): void;
  onClose(): void;
};

export default function PoiFilters({ visible, poiFilter, eventType, onChange, onClose }: Props) {
  const [expanded, setExpanded] = useState(false);
  const hiddenCount = POI_OPTIONS.length - visiblePoiOptions(poiFilter, false).length;
  const has = (value: PoiFilter) => poiFilter.includes(value);
  const toggle = (value: PoiFilter) => onChange(has(value) ? poiFilter.filter(item => item !== value) : [...poiFilter, value], eventType);
  const showsPlaces = poiFilter.some(value => value !== 'events');

  function option(label: string, selected: boolean, onPress: () => void, role: 'radio' | 'checkbox' = 'radio') {
    return <Pressable key={label} accessibilityRole={role} accessibilityState={{ checked: selected }} aria-checked={selected}
      onPress={onPress} style={[styles.option, selected && styles.selected]}>
      <Text style={[styles.optionText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>;
  }

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <View style={styles.panel} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Map filters</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close map filters" onPress={onClose} style={styles.close}><X size={24} color="#404954" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.label}>Show on map</Text>
          <Text style={styles.hint}>Choose one or more.</Text>
          <View accessibilityLabel="Points of interest" style={styles.options}>
            {option('Show all', poiFilter.length === 0, () => onChange([], 'all'), 'checkbox')}
            {visiblePoiOptions(poiFilter, expanded).map(([value, label]) =>
              option(label, has(value), () => toggle(value), 'checkbox'))}
          </View>
          {(expanded || hiddenCount > 0) && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
            onPress={() => setExpanded(open => !open)} style={styles.more}>
            <Text style={styles.optionText}>{expanded ? 'See less' : `See more (${hiddenCount})`}</Text>
          </Pressable>}
          {(poiFilter.length === 0 || has('events')) && <>
            <Text style={styles.label}>Event type</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Event type" style={styles.options}>
              {([['all', 'All types'], ['CULTURAL', 'Cultural'], ['SPORTS', 'Sports'], ['OTHER', 'Other']] as const).map(([value, label]) =>
                option(label, eventType === value, () => onChange(poiFilter, value)))}
            </View>
            <Text style={styles.hint}>Types are inferred from event titles and descriptions. Unclassified events appear under Other.</Text>
          </>}
          {has('attractions') && <Text style={styles.hint}>Tourist attractions: tourism and cultural places, including museums and theatres.</Text>}
          {has('hotels') && <Text style={styles.hint}>Hotels: hotels, motels, hostels and guest houses.</Text>}
          {has('restaurants') && <Text style={styles.hint}>Restaurants: restaurants only; cafés, bars and fast food are not included.</Text>}
          {has('cafes') && <Text style={styles.hint}>Coffee shops: cafés and coffee shops.</Text>}
          {has('markets') && <Text style={styles.hint}>Markets: supermarkets, convenience stores and marketplaces.</Text>}
          {has('bars') && <Text style={styles.hint}>Bars: bars and pubs.</Text>}
          {has('pharmacies') && <Text style={styles.hint}>Pharmacies: pharmacies only; drugstores are not included.</Text>}
          {has('atms') && <Text style={styles.hint}>ATMs: only ATMs that have a name in OpenStreetMap are on the map, so many are missing.</Text>}
          {has('hospitals') && <Text style={styles.hint}>Hospitals: hospitals only; clinics and doctors have their own filter.</Text>}
          {has('education') && <Text style={styles.hint}>Education: kindergartens, schools, colleges and universities.</Text>}
          {has('museums') && <Text style={styles.hint}>Museums: museums only. Tourist attractions also include them.</Text>}
          {has('worship') && <Text style={styles.hint}>Places of worship: churches, monasteries, mosques, synagogues and other places of worship.</Text>}
          {has('banks') && <Text style={styles.hint}>Banks: bank branches; standalone ATMs have their own filter.</Text>}
          {has('fastFood') && <Text style={styles.hint}>Fast food: fast-food restaurants and takeaways.</Text>}
          {has('bakeries') && <Text style={styles.hint}>Bakeries: bakeries, pastry shops and confectioneries.</Text>}
          {has('gasStations') && <Text style={styles.hint}>Gas stations: fuel stations.</Text>}
          {has('clinics') && <Text style={styles.hint}>Clinics & doctors: clinics, doctors and dentists.</Text>}
          {has('postOffices') && <Text style={styles.hint}>Post offices: post offices and parcel lockers.</Text>}
          {has('touristInfo') && <Text style={styles.hint}>Tourist info: tourist information points and viewpoints.</Text>}
          {showsPlaces && <Text style={styles.hint}>Zoom in to see individual places.</Text>}
          <Pressable accessibilityRole="button" onPress={() => onChange([], 'all')} style={styles.option}><Text style={styles.optionText}>Reset filters</Text></Pressable>
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.done}><Text style={styles.selectedText}>Done</Text></Pressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#00000066', justifyContent: 'center', alignItems: 'center', padding: 20 },
  panel: { width: '100%', maxWidth: 440, maxHeight: '90%', backgroundColor: '#fff', borderRadius: 24, padding: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#26313e' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 14 },
  label: { fontSize: 16, fontWeight: '600', color: '#26313e' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: '#dce0e5' },
  optionText: { color: '#0065EB', fontSize: 15, fontWeight: '600' },
  selected: { backgroundColor: '#0065EB', borderColor: '#0065EB' },
  selectedText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  hint: { color: '#626d7a', fontSize: 13, lineHeight: 20 },
  more: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
  done: { marginTop: 16, minHeight: 48, borderRadius: 14, backgroundColor: '#0065EB', alignItems: 'center', justifyContent: 'center' },
});
