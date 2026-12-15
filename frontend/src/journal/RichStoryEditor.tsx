import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { markStyle } from './RichStory';
import { JournalStoryLayout, JournalStoryMediaActions, type StoryMediaItem } from './JournalStoryMedia';
import { useJournalVoiceRecorder } from './useJournalVoiceRecorder';
import type { JournalVoiceClip } from './api';
import { blockAt, COLORS, editStory, FONTS, formatBlocks, formatSelection, HIGHLIGHTS, marksAt,
  MAX_RICH_RUNS, MAX_STORY_LENGTH, segments, selectionHasBlock, selectionHasMark, SIZES,
  type BlockStyle, type Marks, type RichDocument } from './richText';

type StyleKey = keyof Marks;

export default function RichStoryEditor({ value, onChange, disabled, media, tripId, dayId,
                                         mediaEditable, onAddImage, onAddVideo, onAddVoice, onRemoveMedia, onMoveMedia }: {
  value: RichDocument;
  onChange(value: RichDocument): void;
  disabled?: boolean;
  media: StoryMediaItem[];
  tripId: string;
  dayId?: string;
  mediaEditable?: boolean;
  onAddImage(position: number): void;
  onAddVideo(position: number): void;
  onAddVoice(clip: JournalVoiceClip, position: number): void;
  onRemoveMedia(id: string): void;
  onMoveMedia(id: string, position: number): void;
}) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const cursor = useRef(0);
  const focused = useRef(false);
  const recordingPosition = useRef(0);
  const recorder = useJournalVoiceRecorder(clip => onAddVoice(clip, recordingPosition.current));
  const [typingMarks, setTypingMarks] = useState<Marks | null>(null);
  const selected = selection.end > selection.start;
  const currentMarks: Marks = { ...(typingMarks ?? marksAt(value, selection.start)) };
  const lineStart = value.text.lastIndexOf('\n', selection.start - 1) + 1;
  const lineHasText = lineStart < value.text.length && value.text[lineStart] !== '\n';
  if (lineHasText || !typingMarks) {
    const block = blockAt(value, selection.start);
    if (block) currentMarks.block = block;
    else delete currentMarks.block;
  }

  function isActive(key: StyleKey, next: Marks[StyleKey]) {
    return selected
      ? selectionHasMark(value, selection.start, selection.end, key, next)
      : currentMarks[key] === next;
  }

  function apply(key: StyleKey, next: Marks[StyleKey]) {
    if (disabled) return;
    const chosen = next === false || next === 'transparent' || isActive(key, next) ? undefined : next;
    if (selected) {
      const updated = formatSelection(value, selection.start, selection.end, key, chosen);
      if (updated.runs.length <= MAX_RICH_RUNS) onChange(updated);
      return;
    }
    const updated = { ...currentMarks, [key]: chosen };
    if (chosen === undefined) delete updated[key];
    setTypingMarks(updated);
  }

  function option(label: string, key: StyleKey, next: Marks[StyleKey], color?: string) {
    return <Pressable key={`${key}-${label}-${String(next)}`} accessibilityRole="button"
      accessibilityLabel={key === 'color' ? `Set selected text color to ${color}` : `${label} selected text`}
      accessibilityState={{ selected: isActive(key, next) }} disabled={disabled} onPress={() => apply(key, next)}
      style={[editor.option, isActive(key, next) && editor.activeOption, disabled && editor.disabled]}>
      <Text style={[editor.optionText, color ? { color } : null]}>{label}</Text>
    </Pressable>;
  }

  function applyBlock(block: BlockStyle | undefined) {
    if (disabled) return;
    const updated = formatBlocks(value, selection.start, selection.end, block);
    if (updated.runs.length > MAX_RICH_RUNS) return;
    onChange(updated);
    const marks: Marks = { ...currentMarks };
    if (block) marks.block = block;
    else delete marks.block;
    setTypingMarks(marks);
  }

  function blockOption(label: string, block: BlockStyle | undefined) {
    const active = selected
      ? selectionHasBlock(value, selection.start, selection.end, block)
      : currentMarks.block === block;
    return <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Set paragraph to ${label}`}
      accessibilityState={{ selected: active }} disabled={disabled}
      onPress={() => applyBlock(active ? undefined : block)}
      style={[editor.option, active && editor.activeOption, disabled && editor.disabled]}>
      <Text style={editor.optionText}>{label}</Text>
    </Pressable>;
  }

  return <View style={editor.container}>
    <View style={editor.tabs}>
      {(['write', 'preview'] as const).map(item => <Pressable key={item} accessibilityRole="tab"
        accessibilityState={{ selected: tab === item }} onPress={() => setTab(item)}
        style={[editor.tab, tab === item && editor.activeTab]}>
        <Text style={[editor.tabText, tab === item && editor.activeTabText]}>{item === 'write' ? 'Write' : 'Preview'}</Text>
      </Pressable>)}
    </View>
    {tab === 'write' ? <>
      <Text style={editor.hint}>Choose a style before typing, or select words to format them. Tap an active style again to turn it off.</Text>
      <Text style={editor.typingStyle}>Typing style: {markNames(currentMarks).join(' · ') || 'Plain text'}</Text>
      <Text style={editor.toolLabel}>Paragraph</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {blockOption('Plain', undefined)}{blockOption('Heading 1', 'h1')}
        {blockOption('Heading 2', 'h2')}{blockOption('Heading 3', 'h3')}
        {blockOption('Bullets', 'bullet')}{blockOption('Numbers', 'number')}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {option('B', 'bold', true)}{option('I', 'italic', true)}{option('U', 'underline', true)}
      </ScrollView>
      <Text style={editor.toolLabel}>Font</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {FONTS.map(font => option(font === 'sans' ? 'Sans' : font === 'serif' ? 'Editorial' : 'Typewriter', 'font', font))}
      </ScrollView>
      <Text style={editor.toolLabel}>Size</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {SIZES.map(size => option(String(size), 'size', size))}
      </ScrollView>
      <Text style={editor.toolLabel}>Text color</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {COLORS.map(color => option('●', 'color', color, color))}
      </ScrollView>
      <Text style={editor.toolLabel}>Highlight</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={editor.tools}>
        {HIGHLIGHTS.map(color => <Pressable key={color} accessibilityRole="button" accessibilityLabel={color === 'transparent' ? 'Remove highlight' : `Highlight ${color}`}
          disabled={disabled} onPress={() => apply('highlight', color)}
          style={[editor.swatch, { backgroundColor: color === 'transparent' ? '#fff' : color },
            isActive('highlight', color) && editor.activeOption, disabled && editor.disabled]}>
          {color === 'transparent' && <Text style={editor.optionText}>None</Text>}
        </Pressable>)}
      </ScrollView>
      <TextInput value={value.text} onChangeText={text => {
        if (text.length <= MAX_STORY_LENGTH) {
          onChange(editStory(value, text, typingMarks ? currentMarks : null, selection));
          if (typingMarks?.block?.startsWith('h')
            && text.split('\n').length > value.text.split('\n').length) {
            const next: Marks = { ...typingMarks };
            delete next.block;
            setTypingMarks(next);
          }
        }
      }} onFocus={() => { focused.current = true; }} onBlur={() => { focused.current = false; }}
        onSelectionChange={event => {
          if (!focused.current) return;
          setSelection(event.nativeEvent.selection);
          cursor.current = event.nativeEvent.selection.start;
        }}
        editable={!disabled} maxLength={MAX_STORY_LENGTH} multiline textAlignVertical="top"
        placeholder="What happened? What made it memorable?" placeholderTextColor="#69788b"
        accessibilityLabel="Day description" style={editor.input} />
      {mediaEditable && <>
        <JournalStoryMediaActions onAddImage={() => onAddImage(cursor.current)}
          onAddVideo={() => onAddVideo(cursor.current)} onRecordVoice={() => {
            recordingPosition.current = cursor.current;
            void recorder.start();
          }} recording={recorder.recording} />
        {recorder.recording && <View style={editor.recordingRow}>
          <Text style={editor.recordingText}>Recording {Math.ceil(recorder.elapsedMs / 1000)} / 60 seconds</Text>
          <Pressable accessibilityRole="button" onPress={() => { void recorder.finish(); }} style={editor.recordAction}>
            <Text style={editor.recordActionText}>Use recording</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { void recorder.cancel(); }} style={editor.recordAction}>
            <Text style={editor.recordActionText}>Discard</Text>
          </Pressable>
        </View>}
        {!!recorder.error && <Text accessibilityRole="alert" style={editor.recordError}>{recorder.error}</Text>}
      </>}
      <Text style={editor.counter}>{value.text.length}/{MAX_STORY_LENGTH}</Text>
      {!!value.text && <View style={editor.markedStory}>
        <Text style={editor.toolLabel}>Formatting marks</Text>
        <Text style={editor.markedText}>{segments(value).map((part, index) => {
          const names = markNames(part.marks);
          return <Text key={index}>
            {names.length > 0 && <Text style={editor.marker}>⟦{names.join(', ')}⟧</Text>}
            <Text style={markStyle(part.marks)}>{part.text}</Text>
            {names.length > 0 && <Text style={editor.marker}>⟦/⟧</Text>}
          </Text>;
        })}</Text>
      </View>}
      {(value.text.length > 0 || media.length > 0) && <View style={editor.markedStory}>
        <Text style={editor.toolLabel}>Story layout</Text>
        <JournalStoryLayout document={value} tripId={tripId} dayId={dayId} items={media}
          onRemove={mediaEditable ? onRemoveMedia : undefined}
          onMove={mediaEditable ? id => onMoveMedia(id, cursor.current) : undefined} />
      </View>}
    </> : <View style={editor.preview}>
      {value.text || media.length ? <JournalStoryLayout document={value} tripId={tripId} dayId={dayId} items={media} />
        : <Text style={editor.empty}>Your story will appear here.</Text>}
    </View>}
  </View>;
}

function markNames(marks: Marks): string[] {
  const names: string[] = [];
  if (marks.bold) names.push('bold');
  if (marks.italic) names.push('italic');
  if (marks.underline) names.push('underline');
  if (marks.font) names.push(marks.font === 'serif' ? 'editorial' : marks.font === 'mono' ? 'typewriter' : 'sans');
  if (marks.size) names.push(`${marks.size}px`);
  if (marks.color) names.push(`color ${marks.color}`);
  if (marks.highlight) names.push(`highlight ${marks.highlight}`);
  if (marks.block) names.push(marks.block === 'bullet' ? 'bulleted list'
    : marks.block === 'number' ? 'numbered list' : `heading ${marks.block.slice(1)}`);
  return names;
}

const editor = StyleSheet.create({
  container: { borderWidth: 1, borderColor: '#d6e0e9', borderRadius: 20, backgroundColor: '#fff', padding: 14, gap: 7 },
  tabs: { flexDirection: 'row', borderRadius: 14, backgroundColor: '#edf2f8', padding: 4, marginBottom: 4 },
  tab: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  activeTab: { backgroundColor: '#0065EB' }, tabText: { color: '#526276', fontWeight: '700' },
  activeTabText: { color: '#fff' }, hint: { color: '#637084', fontSize: 13, lineHeight: 19 },
  typingStyle: { color: '#0053c5', fontSize: 13, fontWeight: '700' },
  tools: { gap: 7, paddingVertical: 3 }, toolLabel: { color: '#354257', fontWeight: '700', fontSize: 13, marginTop: 3 },
  option: { minWidth: 42, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: '#cbd7e3',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: '#f8fbff' },
  optionText: { color: '#263447', fontWeight: '700' }, disabled: { opacity: 0.45 },
  activeOption: { borderColor: '#0065EB', borderWidth: 2, backgroundColor: '#eaf2ff' },
  swatch: { minWidth: 46, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: '#cbd7e3',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  input: { minHeight: 160, borderWidth: 1, borderColor: '#c5ccd6', borderRadius: 14, padding: 14,
    fontSize: 16, color: '#202632', marginTop: 8 }, counter: { alignSelf: 'flex-end', color: '#637084', fontSize: 12 },
  preview: { minHeight: 160, padding: 14, backgroundColor: '#f8fbff', borderRadius: 14 },
  empty: { color: '#69788b' },
  markedStory: { marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: '#f4f7fb', gap: 6 },
  markedText: { color: '#354257', fontSize: 15, lineHeight: 25 },
  marker: { color: '#0065EB', fontSize: 12, fontWeight: '700' },
  recordingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  recordingText: { color: '#354257', fontWeight: '700' },
  recordAction: { padding: 10, borderRadius: 10, backgroundColor: '#eaf2ff' },
  recordActionText: { color: '#0053c5', fontWeight: '700' },
  recordError: { color: '#a52236' },
});
