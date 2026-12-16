import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Plus, Tag, X } from 'lucide-react-native';

const MAX_TAGS = 8;
const MAX_TAG_LENGTH = 24;
const SUGGESTED_TAGS = ['food', 'people', 'adventure', 'culture', 'nature', 'history', 'art', 'relaxation'];
const TAG_PATTERN = /^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u;

export default function JournalDayTags({ value, onChange, disabled }: {
  value: string[];
  onChange(tags: string[]): void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  function add(raw: string) {
    const tag = raw.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
    if (!tag || tag.length > MAX_TAG_LENGTH || !TAG_PATTERN.test(tag)) {
      setError('Use up to 24 letters or numbers. Spaces and hyphens are allowed.');
      return;
    }
    if (value.includes(tag)) {
      setError('This tag is already on this day.');
      return;
    }
    if (value.length >= MAX_TAGS) {
      setError('You can add up to eight tags.');
      return;
    }
    onChange([...value, tag]);
    setDraft('');
    setError(null);
  }

  function remove(tag: string) {
    onChange(value.filter(item => item !== tag));
    setError(null);
  }

  return <View style={styles.section}>
    <View style={styles.heading}><Tag size={18} color="#0065EB" />
      <Text style={styles.headingText}>Tags</Text><Text style={styles.count}>{value.length}/{MAX_TAGS}</Text>
    </View>
    {value.length > 0 && <View style={styles.chips}>
      {value.map(tag => <Pressable key={tag} accessibilityRole="button"
        accessibilityLabel={`Remove ${tag} tag`} disabled={disabled} onPress={() => remove(tag)}
        style={[styles.selectedChip, disabled && styles.disabled]}>
        <Text style={styles.selectedText}>{tag}</Text><X size={15} color="#0053c5" />
      </Pressable>)}
    </View>}
    {!disabled && <>
      <View style={styles.chips}>
        {SUGGESTED_TAGS.filter(tag => !value.includes(tag)).map(tag => <Pressable key={tag}
          accessibilityRole="button" accessibilityLabel={`Add ${tag} tag`}
          disabled={value.length >= MAX_TAGS} onPress={() => add(tag)}
          style={[styles.suggestion, value.length >= MAX_TAGS && styles.disabled]}>
          <Plus size={14} color="#526276" /><Text style={styles.suggestionText}>{tag}</Text>
        </Pressable>)}
      </View>
      <View style={styles.inputRow}>
        <TextInput value={draft} onChangeText={setDraft} maxLength={MAX_TAG_LENGTH + 8}
          editable={value.length < MAX_TAGS} onSubmitEditing={() => add(draft)} returnKeyType="done"
          placeholder="Add your own tag" placeholderTextColor="#69788b" accessibilityLabel="Custom day tag"
          style={styles.input} />
        <Pressable accessibilityRole="button" accessibilityLabel="Add custom tag"
          disabled={!draft.trim() || value.length >= MAX_TAGS} onPress={() => add(draft)}
          style={[styles.addButton, (!draft.trim() || value.length >= MAX_TAGS) && styles.disabled]}>
          <Plus size={19} color="#fff" />
        </Pressable>
      </View>
    </>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headingText: { color: '#202632', fontWeight: '700', fontSize: 16 },
  count: { color: '#637084', marginLeft: 'auto', fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectedChip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 12, flexDirection: 'row',
    alignItems: 'center', gap: 7, backgroundColor: '#eaf2ff' },
  selectedText: { color: '#0053c5', fontWeight: '700', fontSize: 13 },
  suggestion: { minHeight: 44, borderRadius: 22, paddingHorizontal: 12, flexDirection: 'row',
    alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#d6e0e9', backgroundColor: '#fff' },
  suggestionText: { color: '#526276', fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: '#c5ccd6',
    backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 15, color: '#202632' },
  addButton: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#0065EB',
    alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 }, error: { color: '#a52236', fontSize: 13 },
});
