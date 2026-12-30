import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import catalog from '../data/emojiCatalog.json';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text, TextInput } from '../../theme/typography';

type EmojiEntry = [glyph: string, name: string, groupIndex: number];

const EMOJIS = catalog.emojis as EmojiEntry[];
const GROUPS = catalog.groups;

interface Props {
  onClose: () => void;
  onSelect: (emoji: string) => void;
}

export default function EmojiPicker({ onClose, onSelect }: Props) {
  const { height } = useWindowDimensions();
  const [groupIndex, setGroupIndex] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const results = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return EMOJIS.filter(([glyph, name, group]) =>
      (groupIndex === null || group === groupIndex)
      && (!query || name.toLocaleLowerCase().includes(query) || glyph.includes(query)));
  }, [groupIndex, search]);

  return <View style={[styles.panel, { height: Math.min(340, Math.max(210, height * 0.42)) }]}>
    <View style={styles.heading}>
      <View>
        <Text style={styles.title}>Add an emoji</Text>
        <Text style={styles.subtitle}>Browse the full emoji collection</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close emoji palette"
        onPress={onClose} style={styles.closeButton}><X size={18} color={colors.ink} /></Pressable>
    </View>
    <View style={styles.searchBox}>
      <Search size={17} color={colors.ink2} />
      <TextInput accessibilityLabel="Search emojis" value={search} onChangeText={setSearch}
        placeholder="Search emojis" placeholderTextColor={colors.placeholder} style={styles.searchInput} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}
      keyboardShouldPersistTaps="always" contentContainerStyle={styles.categories}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: groupIndex === null }}
        onPress={() => setGroupIndex(null)} style={[styles.category, groupIndex === null && styles.activeCategory]}>
        <Text style={[styles.categoryText, groupIndex === null && styles.activeCategoryText]}>All</Text>
      </Pressable>
      {GROUPS.map((group, index) => <Pressable key={group} accessibilityRole="button"
        accessibilityState={{ selected: groupIndex === index }} onPress={() => setGroupIndex(index)}
        style={[styles.category, groupIndex === index && styles.activeCategory]}>
        <Text style={[styles.categoryText, groupIndex === index && styles.activeCategoryText]}>{group}</Text>
      </Pressable>)}
    </ScrollView>
    <FlatList data={results} keyExtractor={([glyph], index) => `${glyph}-${index}`} numColumns={8}
      keyboardShouldPersistTaps="always" initialNumToRender={48} maxToRenderPerBatch={64}
      windowSize={5} style={styles.list} contentContainerStyle={styles.grid}
      renderItem={({ item: [glyph, name] }) => <Pressable accessibilityRole="button"
        accessibilityLabel={`Add ${name} emoji`} onPress={() => onSelect(glyph)} style={styles.emojiButton}>
        <Text style={styles.emoji}>{glyph}</Text>
      </Pressable>}
      ListEmptyComponent={<Text style={styles.noResults}>No emojis match this search.</Text>} />
  </View>;
}

const styles = StyleSheet.create({
  panel: { alignSelf: 'center', width: '94%', maxWidth: 600, marginBottom: 8,
    padding: 14, borderRadius: radii.card, borderCurve: 'continuous',
    backgroundColor: colors.surface, boxShadow: shadows.s2 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  subtitle: { color: colors.ink3, fontSize: 12, marginTop: 2 },
  closeButton: { width: 44, height: 44, borderRadius: radii.pill, backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 14,
    borderRadius: radii.pill, backgroundColor: colors.surface2 },
  searchInput: { flex: 1, color: colors.ink, fontSize: 14, outlineWidth: 0 },
  categoryScroll: { flexGrow: 0, maxHeight: 56 },
  categories: { gap: 6, paddingVertical: 10 },
  category: { paddingHorizontal: 14, height: 36, borderRadius: radii.pill, backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center' },
  activeCategory: { backgroundColor: colors.primary },
  categoryText: { color: colors.ink2, fontSize: 12, fontWeight: '700' },
  activeCategoryText: { color: colors.onPrimary },
  list: { flex: 1 },
  grid: { paddingBottom: 8 },
  emojiButton: { width: '12.5%', height: 44, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 25 },
  noResults: { color: colors.ink3, fontSize: 12.5, textAlign: 'center', marginTop: 30 },
});
