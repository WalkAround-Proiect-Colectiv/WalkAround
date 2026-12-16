import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, Highlighter, List, ListOrdered, Palette, Plus, Type, X } from 'lucide-react-native';
import { markStyle } from './RichStory';
import { JournalStoryLayout, JournalStoryMediaActions, type StoryMediaItem } from './JournalStoryMedia';
import { useJournalVoiceRecorder } from './useJournalVoiceRecorder';
import type { JournalVoiceClip } from './api';
import { blockAt, COLORS, editStory, FONTS, formatBlocks, formatSelection, HIGHLIGHTS, marksAt,
  MAX_RICH_RUNS, MAX_STORY_LENGTH, segments, selectionHasBlock, selectionHasMark, SIZES,
  type BlockStyle, type Marks, type RichDocument } from './richText';

type StyleKey = keyof Marks;
type ToolPanel = 'paragraph' | 'font' | 'color' | 'insert';
type TextSelection = { start: number; end: number };
const PARAGRAPH_LABELS: Record<BlockStyle, string> = {
  h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3',
  bullet: 'Bullets', number: 'Numbers',
};
const PARAGRAPH_SHORT_LABELS: Record<BlockStyle, string> = {
  h1: 'H1', h2: 'H2', h3: 'H3', bullet: 'List', number: '1. List',
};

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
  const [toolPanel, setToolPanel] = useState<ToolPanel | null>(null);
  const [selection, setSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [lockedSelection, setLockedSelection] = useState<TextSelection | null>(null);
  const selectionRef = useRef<TextSelection>(selection);
  const lockedSelectionRef = useRef<TextSelection | null>(null);
  const cursor = useRef(0);
  const focused = useRef(false);
  const recordingPosition = useRef(0);
  const recorder = useJournalVoiceRecorder(clip => onAddVoice(clip, recordingPosition.current));
  const [typingMarks, setTypingMarks] = useState<Marks | null>(null);
  const activeSelection = lockedSelection ?? selection;
  const selected = activeSelection.end > activeSelection.start;
  const currentMarks: Marks = { ...(typingMarks ?? marksAt(value, activeSelection.start)) };
  const lineStart = value.text.lastIndexOf('\n', activeSelection.start - 1) + 1;
  const lineHasText = lineStart < value.text.length && value.text[lineStart] !== '\n';
  if (lineHasText || !typingMarks) {
    const block = blockAt(value, activeSelection.start);
    if (block) currentMarks.block = block;
    else delete currentMarks.block;
  }

  function preserveSelection() {
    const range = lockedSelectionRef.current ?? selectionRef.current;
    if (range.end <= range.start) return;
    lockedSelectionRef.current = range;
    setLockedSelection(range);
  }

  function releaseSelection() {
    lockedSelectionRef.current = null;
    setLockedSelection(null);
  }

  function isActive(key: StyleKey, next: Marks[StyleKey]) {
    return selected
      ? selectionHasMark(value, activeSelection.start, activeSelection.end, key, next)
      : currentMarks[key] === next;
  }

  function apply(key: StyleKey, next: Marks[StyleKey]) {
    if (disabled) return;
    const range = lockedSelectionRef.current ?? activeSelection;
    const alreadyActive = range.end > range.start
      ? selectionHasMark(value, range.start, range.end, key, next)
      : currentMarks[key] === next;
    const chosen = next === false || next === 'transparent' || alreadyActive ? undefined : next;
    if (range.end > range.start) {
      const updated = formatSelection(value, range.start, range.end, key, chosen);
      if (updated.runs.length <= MAX_RICH_RUNS) onChange(updated);
      return;
    }
    const updated = { ...currentMarks, [key]: chosen };
    if (chosen === undefined) delete updated[key];
    setTypingMarks(updated);
  }

  function option(label: string, key: StyleKey, next: Marks[StyleKey]) {
    return <Pressable key={`${key}-${label}-${String(next)}`} accessibilityRole="button"
      accessibilityLabel={`Set ${key} to ${label}`}
      accessibilityState={{ selected: isActive(key, next) }} disabled={disabled}
      onPressIn={preserveSelection} onPress={() => apply(key, next)}
      style={[editor.option, isActive(key, next) && editor.activeOption, disabled && editor.disabled]}>
      <Text style={editor.optionText}>{label}</Text>
    </Pressable>;
  }

  function applyBlock(block: BlockStyle | undefined) {
    if (disabled) return;
    const range = lockedSelectionRef.current ?? activeSelection;
    const updated = formatBlocks(value, range.start, range.end, block);
    if (updated.runs.length > MAX_RICH_RUNS) return;
    onChange(updated);
    const marks: Marks = { ...currentMarks };
    if (block) marks.block = block;
    else delete marks.block;
    setTypingMarks(marks);
  }

  function blockOption(label: string, block: BlockStyle | undefined) {
    const active = selected
      ? selectionHasBlock(value, activeSelection.start, activeSelection.end, block)
      : currentMarks.block === block;
    return <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Set paragraph to ${label}`}
      accessibilityState={{ selected: active }} disabled={disabled}
      onPressIn={preserveSelection}
      onPress={() => {
        const range = lockedSelectionRef.current ?? activeSelection;
        const alreadyActive = range.end > range.start
          ? selectionHasBlock(value, range.start, range.end, block)
          : currentMarks.block === block;
        applyBlock(alreadyActive ? undefined : block);
        setToolPanel(null);
      }}
      style={[editor.option, active && editor.activeOption, disabled && editor.disabled]}>
      {block === 'bullet' && <List size={17} color="#354257" />}
      {block === 'number' && <ListOrdered size={17} color="#354257" />}
      <Text style={editor.optionText}>{label}</Text>
    </Pressable>;
  }

  function togglePanel(panel: ToolPanel) {
    setToolPanel(current => current === panel ? null : panel);
  }

  function swatch(key: 'color' | 'highlight', color: Marks['color'] | Marks['highlight']) {
    const clear = color === 'transparent';
    const active = isActive(key, color);
    return <Pressable key={`${key}-${color}`} accessibilityRole="button"
      accessibilityLabel={clear ? 'Remove highlight' : `Set ${key === 'color' ? 'text color' : 'highlight'} to ${color}`}
      accessibilityState={{ selected: active }} disabled={disabled}
      onPressIn={preserveSelection} onPress={() => apply(key, color)}
      style={[editor.colorOption, active && editor.activeColorOption, disabled && editor.disabled]}>
      <View style={[editor.colorDot, { backgroundColor: clear ? '#fff' : color },
        clear && editor.clearColorDot]}>
        {active && <Text style={{ color: key === 'color' && color !== '#202632' ? '#fff' : '#202632' }}>✓</Text>}
      </View>
    </Pressable>;
  }

  const paragraphLabel = currentMarks.block ? PARAGRAPH_LABELS[currentMarks.block] : 'Body text';
  const paragraphShortLabel = currentMarks.block ? PARAGRAPH_SHORT_LABELS[currentMarks.block] : 'Body';

  return <View style={editor.container}>
    <View style={editor.tabs}>
      {(['write', 'preview'] as const).map(item => <Pressable key={item} accessibilityRole="tab"
        accessibilityState={{ selected: tab === item }} onPress={() => {
          setTab(item);
          setToolPanel(null);
          releaseSelection();
        }}
        style={[editor.tab, tab === item && editor.activeTab]}>
        <Text style={[editor.tabText, tab === item && editor.activeTabText]}>{item === 'write' ? 'Write' : 'Preview'}</Text>
      </Pressable>)}
    </View>
    {tab === 'write' ? <>
      <View style={editor.toolbar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always"
          contentContainerStyle={editor.toolbarRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Paragraph style: ${paragraphLabel}`}
            accessibilityState={{ expanded: toolPanel === 'paragraph' }}
            onPressIn={preserveSelection} onPress={() => togglePanel('paragraph')} style={[editor.toolbarPicker,
              toolPanel === 'paragraph' && editor.toolbarSelected]}>
            <Text style={[editor.toolbarPickerText, toolPanel === 'paragraph' && editor.toolbarSelectedText]}>
              {paragraphShortLabel}
            </Text>
            <ChevronDown size={16} color={toolPanel === 'paragraph' ? '#fff' : '#354257'} />
          </Pressable>
          {mediaEditable && <Pressable accessibilityRole="button" accessibilityLabel="Insert story media"
            accessibilityState={{ expanded: toolPanel === 'insert' }} onPressIn={preserveSelection}
            onPress={() => togglePanel('insert')}
            style={[editor.toolbarButton, toolPanel === 'insert' && editor.toolbarSelected]}>
            <Plus size={20} color={toolPanel === 'insert' ? '#fff' : '#354257'} />
          </Pressable>}
          <View style={editor.toolbarDivider} />
          {(['bold', 'italic', 'underline'] as const).map((key, index) => {
            const active = isActive(key, true);
            return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Toggle ${key}`}
              accessibilityState={{ selected: active }} disabled={disabled}
              onPressIn={preserveSelection} onPress={() => apply(key, true)}
              style={[editor.toolbarButton, active && editor.toolbarSelected,
                disabled && editor.disabled]}>
              <Text style={[editor.formatGlyph, index === 0 && editor.boldGlyph,
                index === 1 && editor.italicGlyph, index === 2 && editor.underlineGlyph,
                active && editor.toolbarSelectedText]}>{['B', 'I', 'U'][index]}</Text>
            </Pressable>;
          })}
          <View style={editor.toolbarDivider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Font and size"
            accessibilityState={{ expanded: toolPanel === 'font' }} onPressIn={preserveSelection}
            onPress={() => togglePanel('font')}
            style={[editor.toolbarButton, toolPanel === 'font' && editor.toolbarSelected]}>
            <Type size={20} color={toolPanel === 'font' ? '#fff' : '#354257'} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Text color and highlight"
            accessibilityState={{ expanded: toolPanel === 'color' }} onPressIn={preserveSelection}
            onPress={() => togglePanel('color')}
            style={[editor.toolbarButton, toolPanel === 'color' && editor.toolbarSelected]}>
            <Palette size={20} color={toolPanel === 'color' ? '#fff' : '#354257'} />
          </Pressable>
        </ScrollView>
        {toolPanel && <View style={editor.toolPanel}>
          <View style={editor.panelHeader}>
            <Text style={editor.panelTitle}>{toolPanel === 'paragraph' ? 'Paragraph style'
              : toolPanel === 'font' ? 'Font and size'
                : toolPanel === 'color' ? 'Color and highlight' : 'Insert into story'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close formatting options"
              onPress={() => setToolPanel(null)} style={editor.panelClose}>
              <X size={18} color="#526276" />
            </Pressable>
          </View>
          {toolPanel === 'paragraph' && <View style={editor.optionWrap}>
            {blockOption('Plain', undefined)}{blockOption('Heading 1', 'h1')}
            {blockOption('Heading 2', 'h2')}{blockOption('Heading 3', 'h3')}
            {blockOption('Bullets', 'bullet')}{blockOption('Numbers', 'number')}
          </View>}
          {toolPanel === 'font' && <>
            <Text style={editor.toolLabel}>Font</Text>
            <View style={editor.optionWrap}>
              {FONTS.map(font => option(font === 'sans' ? 'Sans' : font === 'serif' ? 'Editorial' : 'Typewriter', 'font', font))}
            </View>
            <Text style={editor.toolLabel}>Size</Text>
            <View style={editor.optionWrap}>{SIZES.map(size => option(String(size), 'size', size))}</View>
          </>}
          {toolPanel === 'color' && <>
            <Text style={editor.toolLabel}>Text color</Text>
            <View style={editor.optionWrap}>{COLORS.map(color => swatch('color', color))}</View>
            <View style={editor.panelSubheading}><Highlighter size={17} color="#526276" />
              <Text style={editor.toolLabel}>Highlight</Text></View>
            <View style={editor.optionWrap}>{HIGHLIGHTS.map(color => swatch('highlight', color))}</View>
          </>}
          {toolPanel === 'insert' && mediaEditable && <JournalStoryMediaActions
            onAddImage={() => { setToolPanel(null); onAddImage(activeSelection.start); }}
            onAddVideo={() => { setToolPanel(null); onAddVideo(activeSelection.start); }}
            onRecordVoice={() => {
              setToolPanel(null);
              recordingPosition.current = activeSelection.start;
              void recorder.start();
            }} recording={recorder.recording} />}
        </View>}
      </View>
      {(selected || markNames(currentMarks).length > 0) && <Text style={editor.styleSummary} numberOfLines={1}>
        {selected ? 'Selected text' : 'Typing'}: {markNames(currentMarks).join(' · ') || 'Plain text'}
      </Text>}
      <TextInput value={value.text} onChangeText={text => {
        if (text.length <= MAX_STORY_LENGTH) {
          releaseSelection();
          onChange(editStory(value, text, typingMarks ? currentMarks : null, selection));
          if (typingMarks?.block?.startsWith('h')
            && text.split('\n').length > value.text.split('\n').length) {
            const next: Marks = { ...typingMarks };
            delete next.block;
            setTypingMarks(next);
          }
        }
      }} onFocus={() => { focused.current = true; releaseSelection(); }}
        onPressIn={releaseSelection} onBlur={() => { focused.current = false; }}
        onSelectionChange={event => {
          if (!focused.current) return;
          const next = event.nativeEvent.selection;
          if (lockedSelectionRef.current && next.start === next.end) return;
          selectionRef.current = next;
          setSelection(next);
          cursor.current = next.start;
          if (lockedSelectionRef.current) releaseSelection();
        }}
        editable={!disabled} maxLength={MAX_STORY_LENGTH} multiline textAlignVertical="top"
        placeholder="What happened? What made it memorable?" placeholderTextColor="#69788b"
        accessibilityLabel="Day description" style={editor.input} />
      {mediaEditable && <>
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
      {value.runs.length > 0 && <View style={editor.markedStory}>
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
  container: { borderWidth: 1, borderColor: '#d6e0e9', borderRadius: 20, backgroundColor: '#fff', padding: 12, gap: 10 },
  tabs: { flexDirection: 'row', borderRadius: 14, backgroundColor: '#edf2f8', padding: 4, marginBottom: 4 },
  tab: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  activeTab: { backgroundColor: '#0065EB' }, tabText: { color: '#526276', fontWeight: '700' },
  activeTabText: { color: '#fff' },
  toolbar: { backgroundColor: '#f3f6fa', borderRadius: 16, overflow: 'hidden' },
  toolbarRow: { minHeight: 60, alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  toolbarPicker: { minHeight: 48, borderRadius: 11, paddingHorizontal: 10, flexDirection: 'row',
    alignItems: 'center', gap: 5, backgroundColor: '#fff' },
  toolbarPickerText: { color: '#354257', fontWeight: '700', fontSize: 13 },
  toolbarDivider: { height: 25, width: 1, backgroundColor: '#cbd7e3', marginHorizontal: 3 },
  toolbarButton: { width: 48, height: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toolbarSelected: { backgroundColor: '#0065EB' }, toolbarSelectedText: { color: '#fff' },
  formatGlyph: { color: '#354257', fontSize: 17 }, boldGlyph: { fontWeight: '800' },
  italicGlyph: { fontStyle: 'italic' }, underlineGlyph: { textDecorationLine: 'underline' },
  toolPanel: { padding: 12, paddingTop: 8, gap: 10, backgroundColor: '#fff', borderTopWidth: 1,
    borderTopColor: '#dce4ec' },
  panelHeader: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { color: '#202632', fontWeight: '700', fontSize: 15 },
  panelClose: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  panelSubheading: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toolLabel: { color: '#526276', fontWeight: '700', fontSize: 12 },
  option: { minHeight: 48, borderRadius: 11, borderWidth: 1, borderColor: '#cbd7e3',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 12, backgroundColor: '#fff' },
  optionText: { color: '#263447', fontWeight: '700', fontSize: 13 }, disabled: { opacity: 0.45 },
  activeOption: { borderColor: '#0065EB', borderWidth: 2, backgroundColor: '#eaf2ff' },
  colorOption: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#cbd7e3',
    alignItems: 'center', justifyContent: 'center' },
  activeColorOption: { borderColor: '#0065EB', borderWidth: 2, backgroundColor: '#eaf2ff' },
  colorDot: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  clearColorDot: { borderWidth: 1, borderColor: '#cbd7e3' },
  styleSummary: { color: '#526276', fontSize: 12, paddingHorizontal: 3 },
  input: { minHeight: 210, borderWidth: 1, borderColor: '#c5ccd6', borderRadius: 14, padding: 14,
    fontSize: 16, color: '#202632' }, counter: { alignSelf: 'flex-end', color: '#637084', fontSize: 12 },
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
