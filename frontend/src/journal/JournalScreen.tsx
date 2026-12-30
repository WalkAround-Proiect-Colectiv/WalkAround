import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react-native';
import { useSession } from '../login/components/SessionProvider';
import RoomPage from '../theme/RoomPage';
import { colors, fonts, MIN_TOUCH, radii, rooms, shadows } from '../theme/tokens';
import { Text, TextInput } from '../theme/typography';
import { Button } from '../theme/ui';
import { applyDraft, loadEntries, saveEntries, type JournalDraft, type JournalEntry } from './storage';

const EMPTY: JournalDraft = { title: '', place: '', note: '' };

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function Field({ label, value, onChange, multiline, placeholder }: { label: string; value: string; onChange(value: string): void; multiline?: boolean; placeholder: string }) {
  return <View style={{ gap: 6 }}>
    <Text style={{ color: colors.ink, fontSize: 14.5, fontWeight: '700' }}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} multiline={multiline}
      style={{
        minHeight: multiline ? 140 : 52, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radii.input, borderCurve: 'continuous',
        backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.lineStrong, color: colors.ink, fontSize: 16,
        textAlignVertical: multiline ? 'top' : 'center',
      }} />
  </View>;
}

function Editor({ initial, saving, error, onCancel, onSave }: { initial: JournalDraft; saving: boolean; error: string | null; onCancel(): void; onSave(draft: JournalDraft): void }) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const valid = draft.title.trim().length > 0;
  return <Modal visible transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
      <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', maxHeight: '92%', backgroundColor: colors.bg, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, borderCurve: 'continuous', boxShadow: shadows.s3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingBottom: 8 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, color: colors.ink }}>{initial.title ? 'Edit entry' : 'New entry'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onCancel} style={{ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 22, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} color={colors.ink} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 16, paddingBottom: Math.max(insets.bottom, 12) + 16 }}>
          <Field label="Title" value={draft.title} onChange={title => setDraft(d => ({ ...d, title }))} placeholder="Sunrise on Ciucaș Peak" />
          <Field label="Place" value={draft.place} onChange={place => setDraft(d => ({ ...d, place }))} placeholder="Carpathians, Romania" />
          <Field label="Notes" value={draft.note} onChange={note => setDraft(d => ({ ...d, note }))} multiline placeholder="What did you see, eat, feel?" />
          {error && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 14.5, fontWeight: '600' }}>{error}</Text>}
          <Button label={saving ? 'Saving…' : 'Save entry'} disabled={!valid || saving} fullWidth onPress={() => onSave(draft)} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function EntryCard({ entry, onEdit, onDelete }: { entry: JournalEntry; onEdit(): void; onDelete(): void }) {
  return <View style={{ flexGrow: 1, flexBasis: 320, padding: 22, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: rooms.journal.field, gap: 10, boxShadow: shadows.s1 }}>
    <Text style={{ color: rooms.journal.stamp, fontSize: 13.5, fontWeight: '700' }}>{formatDay(entry.createdAt)}</Text>
    <Text style={{ fontFamily: fonts.display, fontSize: 25, lineHeight: 30, color: colors.ink }}>{entry.title}</Text>
    {!!entry.place && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <MapPin size={16} color={colors.ink} />
      <Text style={{ color: colors.ink, fontSize: 14.5, fontWeight: '600', flexShrink: 1 }}>{entry.place}</Text>
    </View>}
    {!!entry.note && <Text selectable style={{ color: colors.ink, fontSize: 15.5, lineHeight: 23 }}>{entry.note}</Text>}
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${entry.title}`} onPress={onEdit} style={{ minHeight: MIN_TOUCH, paddingHorizontal: 16, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.75)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pencil size={17} color={colors.ink} />
        <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14.5 }}>Edit</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${entry.title}`} onPress={onDelete} style={{ minHeight: MIN_TOUCH, paddingHorizontal: 16, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.75)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Trash2 size={17} color={colors.danger} />
        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 14.5 }}>Delete</Text>
      </Pressable>
    </View>
  </View>;
}

export default function JournalScreen() {
  const { session, ready } = useSession();
  const owner = session?.user.id ?? null;
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ id: string | null; draft: JournalDraft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    setEntries(null);
    loadEntries(owner).then(setEntries).catch(() => { setEntries([]); setLoadError('Your saved notes could not be read on this device.'); });
  }, [owner]);

  // Loading local notes once the owner is known; load() resets state before reading.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function persist(next: JournalEntry[]) {
    setSaving(true);
    setSaveError(null);
    try { await saveEntries(owner, next); setEntries(next); return true; }
    catch { setSaveError('Could not save on this device. Please try again.'); return false; }
    finally { setSaving(false); }
  }

  async function save(draft: JournalDraft) {
    if (!entries) return;
    if (await persist(applyDraft(entries, draft, editor?.id ?? null))) setEditor(null);
  }

  const add = <Button label="New entry" icon={Plus} kind="primary" size="sm" onPress={() => { setSaveError(null); setEditor({ id: null, draft: EMPTY }); }} />;

  return <RoomPage room="journal" title="Journal" subtitle="Your trip notes, saved on this device" right={add}>
    {entries === null && <View style={{ alignItems: 'center', padding: 40 }}><ActivityIndicator color={colors.primary} accessibilityLabel="Loading journal" /></View>}
    {loadError && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 15, fontWeight: '600' }}>{loadError}</Text>}
    {entries !== null && entries.length === 0 && <View style={{ alignItems: 'center', gap: 14, padding: 32, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: rooms.journal.field }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' }}>
        <BookOpen size={30} color={rooms.journal.stamp} />
      </View>
      <Text style={{ fontFamily: fonts.display, fontSize: 26, color: colors.ink, textAlign: 'center' }}>Your first page is waiting</Text>
      <Text style={{ color: colors.ink, fontSize: 15.5, lineHeight: 22, textAlign: 'center', maxWidth: 420 }}>
        Jot down a place, a meal or a moment. Notes stay on this device for now and are not synced to your account.
      </Text>
      <Button label="Write an entry" icon={Plus} onPress={() => setEditor({ id: null, draft: EMPTY })} />
    </View>}
    {entries !== null && entries.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {entries.map(entry => <EntryCard key={entry.id} entry={entry}
        onEdit={() => { setSaveError(null); setEditor({ id: entry.id, draft: { title: entry.title, place: entry.place, note: entry.note } }); }}
        onDelete={() => void persist(entries.filter(item => item.id !== entry.id))} />)}
    </View>}
    {saveError && !editor && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 15, fontWeight: '600' }}>{saveError}</Text>}
    {editor && <Editor initial={editor.draft} saving={saving} error={saveError} onCancel={() => setEditor(null)} onSave={draft => void save(draft)} />}
  </RoomPage>;
}
