import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Clock, MapPin } from 'lucide-react-native';
import type { LocationSearchHistory, RecentLocationSearch, RecentLocationView } from './searchHistory';

type Props = {
  history: LocationSearchHistory;
  onSelectSearch(search: RecentLocationSearch): void;
  onSelectView(view: RecentLocationView): void;
  onClearSearches(): void;
  onClearViews(): void;
};

export default function SearchHistoryPanel({ history, onSelectSearch, onSelectView, onClearSearches, onClearViews }: Props) {
  return <View style={styles.panel}>
    <ScrollView style={styles.list} keyboardShouldPersistTaps="always" nestedScrollEnabled showsVerticalScrollIndicator={false}>
      {history.searches.length > 0 && <View>
        <View style={styles.heading}>
          <Text style={styles.title}>Recent searched locations</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear recent searched locations" onPress={onClearSearches} style={styles.clear}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        </View>
        {history.searches.map((search, index) => <Pressable
            key={search.id}
            accessibilityRole="button"
            accessibilityLabel={`Search again for ${search.query}`}
            onPress={() => onSelectSearch(search)}
            style={[styles.row, index > 0 && styles.rowBorder]}
        >
          <Clock size={17} color="#0065EB" />
          <Text numberOfLines={1} style={styles.name}>{search.query}</Text>
        </Pressable>)}
      </View>}
      {history.views.length > 0 && <View>
        <View style={[styles.heading, history.searches.length > 0 && styles.sectionBorder]}>
          <Text style={styles.title}>Recent viewed locations</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear recent viewed locations" onPress={onClearViews} style={styles.clear}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        </View>
        {history.views.map((view, index) => <Pressable
            key={view.id}
            accessibilityRole="button"
            accessibilityLabel={`Show ${view.name}${view.detail ? `, ${view.detail}` : ''}`}
            onPress={() => onSelectView(view)}
            style={[styles.row, index > 0 && styles.rowBorder]}
        >
          <MapPin size={17} color="#0065EB" />
          <View style={styles.text}>
            <Text numberOfLines={1} style={styles.name}>{view.name}</Text>
            {!!view.detail && <Text numberOfLines={1} style={styles.detail}>{view.detail}</Text>}
          </View>
        </Pressable>)}
      </View>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#d8e0ea', marginTop: 8, paddingVertical: 5, maxHeight: 320, overflow: 'hidden', elevation: 8, shadowColor: '#14243f', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
  list: { flexGrow: 0 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6 },
  sectionBorder: { borderTopWidth: 1, borderColor: '#edf0f3', marginTop: 4, paddingTop: 10 },
  title: { flex: 1, fontSize: 13, fontWeight: '700', color: '#26313e' },
  clear: { minHeight: 36, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  clearText: { fontSize: 13, fontWeight: '600', color: '#0065EB' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, gap: 11 },
  rowBorder: { borderTopWidth: 1, borderColor: '#edf0f3' },
  text: { flex: 1 },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: '#263241' },
  detail: { fontSize: 13, color: '#758091', marginTop: 2 },
});
