import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import { Check, FileText, Plus, Search, StickyNote, Trash2, X } from 'lucide-react-native';
import { journalApi } from './client';
import { journalError, type JournalNote, type JournalNoteInput } from './api';
import { Command, styles as shared } from './ui';

const INK = '#202632';
const BLUE = '#0065EB';

function noteHeading(note: JournalNote): string {
  const title = note.title?.trim();
  if (title) return title;
  const firstLine = (note.content ?? '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(Boolean);
  return firstLine || 'Untitled note';
}

function notePreview(note: JournalNote): string | null {
  const content = note.content?.trim();
  if (!content) return null;
  if (note.title?.trim()) return content;
  const lines = content
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  return lines.length > 1 ? lines.slice(1).join(' ') : null;
}

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function JournalNotesSection({
  tripId,
  notes,
  onNotesChange,
}: {
  tripId: string;
  notes: JournalNote[];
  onNotesChange(updater: (current: JournalNote[]) => JournalNote[]): void;
}) {
  const [filter, setFilter] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<JournalNote | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const createAttempt = useRef<{ key: string; id: string } | null>(null);

  const ordered = useMemo(() => {
    const sorted = [...notes].sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id),
    );
    const term = filter.trim().toLowerCase();
    if (!term) return sorted;
    return sorted.filter(
      note =>
        (note.title ?? '').toLowerCase().includes(term) ||
        (note.content ?? '').toLowerCase().includes(term),
    );
  }, [notes, filter]);

  function openCreate() {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setConfirmDelete(false);
    setError(null);
    createAttempt.current = null;
    setEditorOpen(true);
  }

  function openEdit(note: JournalNote) {
    setEditingNote(note);
    setTitle(note.title ?? '');
    setContent(note.content ?? '');
    setConfirmDelete(false);
    setError(null);
    setEditorOpen(true);
  }

  function closeEditor() {
    if (saving || deleting) return;
    setEditorOpen(false);
    setEditingNote(null);
    setConfirmDelete(false);
    setError(null);
  }

  async function saveNote() {
    if (saving || deleting) return;
    const cleanTitle = title.trim() || null;
    const cleanContent = content.trim() || null;
    if (!cleanTitle && !cleanContent) {
      setError('Write a title or some note text before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingNote) {
        const updated = await journalApi.updateNote(tripId, editingNote.id, {
          title: cleanTitle,
          content: cleanContent,
        });
        onNotesChange(current => [updated, ...current.filter(item => item.id !== updated.id)]);
      } else {
        const key = JSON.stringify({ title: cleanTitle, content: cleanContent });
        if (!createAttempt.current || createAttempt.current.key !== key) {
          createAttempt.current = { key, id: Crypto.randomUUID() };
        }
        const payload: JournalNoteInput = {
          requestId: createAttempt.current.id,
          title: cleanTitle,
          content: cleanContent,
        };
        const created = await journalApi.createNote(tripId, payload);
        onNotesChange(current => [created, ...current.filter(item => item.id !== created.id)]);
      }
      setEditorOpen(false);
      setEditingNote(null);
    } catch (failure) {
      setError(journalError(failure));
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote() {
    if (!editingNote || deleting || saving) return;
    setDeleting(true);
    setError(null);
    try {
      await journalApi.deleteNote(tripId, editingNote.id);
      const removedId = editingNote.id;
      onNotesChange(current => current.filter(item => item.id !== removedId));
      setEditorOpen(false);
      setEditingNote(null);
      setConfirmDelete(false);
    } catch (failure) {
      setError(journalError(failure));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>TRIP NOTES</Text>
          <Text accessibilityRole="header" style={styles.heading}>
            Notes{notes.length > 0 ? ` (${notes.length})` : ''}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a trip note"
          onPress={openCreate}
          style={styles.addButton}
        >
          <Plus size={19} color="#fff" />
          <Text style={styles.addText}>New note</Text>
        </Pressable>
      </View>

      {notes.length >= 2 && (
        <View style={styles.searchBox}>
          <Search size={18} color="#637084" />
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder="Search notes"
            placeholderTextColor="#69788b"
            accessibilityLabel="Search trip notes"
            style={styles.searchInput}
          />
          {!!filter && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear note search"
              onPress={() => setFilter('')}
              hitSlop={8}
            >
              <X size={18} color="#637084" />
            </Pressable>
          )}
        </View>
      )}

      {notes.length === 0 && (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <StickyNote size={26} color={BLUE} />
          </View>
          <Text style={styles.emptyTitle}>No notes for this trip yet</Text>
          <Text style={styles.emptyBody}>
            Keep quick reminders, packing lists, booking codes, or ideas in one place.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Write your first trip note"
            onPress={openCreate}
            style={styles.emptyAction}
          >
            <Plus size={18} color={BLUE} />
            <Text style={styles.emptyActionText}>Write first note</Text>
          </Pressable>
        </View>
      )}

      {notes.length > 0 && ordered.length === 0 && (
        <Text style={shared.muted}>No notes match &ldquo;{filter.trim()}&rdquo;.</Text>
      )}

      {ordered.length > 0 && (
        <View style={styles.list}>
          {ordered.map(note => {
            const heading = noteHeading(note);
            const preview = notePreview(note);
            return (
              <Pressable
                key={note.id}
                accessibilityRole="button"
                accessibilityLabel={`Open note ${heading}`}
                onPress={() => openEdit(note)}
                style={styles.card}
              >
                <View style={styles.cardTop}>
                  <FileText size={17} color={BLUE} />
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {heading}
                  </Text>
                </View>
                {!!preview && (
                  <Text style={styles.cardPreview} numberOfLines={3}>
                    {preview}
                  </Text>
                )}
                <Text style={styles.cardDate}>Updated {formatUpdated(note.updatedAt)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Modal visible={editorOpen} transparent animationType="fade" onRequestClose={closeEditor}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSurface}>
            <View style={styles.modalTopBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close note editor"
                disabled={saving || deleting}
                onPress={closeEditor}
                style={styles.iconPill}
              >
                <X size={20} color={INK} />
              </Pressable>

              <View style={styles.modalTopActions}>
                {editingNote && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete note"
                    disabled={saving || deleting}
                    onPress={() => setConfirmDelete(true)}
                    style={styles.iconPill}
                  >
                    <Trash2 size={19} color="#bd2938" />
                  </Pressable>
                )}
                <Command
                  label="Save"
                  icon={Check}
                  primary
                  disabled={saving || deleting}
                  onPress={() => {
                    void saveNote();
                  }}
                />
              </View>
            </View>

            {confirmDelete && editingNote && (
              <View style={styles.deleteBanner}>
                <Text style={shared.text}>Delete this note permanently?</Text>
                <View style={shared.row}>
                  <Command
                    label={deleting ? 'Deleting…' : 'Confirm delete'}
                    icon={Trash2}
                    danger
                    disabled={deleting}
                    onPress={() => {
                      void deleteNote();
                    }}
                  />
                  <Command
                    label="Cancel"
                    icon={X}
                    disabled={deleting}
                    onPress={() => setConfirmDelete(false)}
                  />
                </View>
              </View>
            )}

            {!!error && (
              <Text accessibilityRole="alert" style={[shared.error, { paddingHorizontal: 20 }]}>
                {error}
              </Text>
            )}

            <ScrollView
              contentContainerStyle={styles.editorBody}
              keyboardShouldPersistTaps="handled"
            >
              <TextInput
                value={title}
                onChangeText={setTitle}
                maxLength={120}
                editable={!saving && !deleting}
                placeholder="Title"
                placeholderTextColor="#8999ad"
                accessibilityLabel="Note title"
                style={styles.titleInput}
              />
              {editingNote && (
                <Text style={styles.editorMeta}>
                  Last edited {formatUpdated(editingNote.updatedAt)}
                </Text>
              )}
              <TextInput
                value={content}
                onChangeText={setContent}
                maxLength={10000}
                multiline
                editable={!saving && !deleting}
                placeholder="Write your note..."
                placeholderTextColor="#8999ad"
                accessibilityLabel="Note content"
                style={styles.contentInput}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 16,
    paddingTop: 18,
    borderTopWidth: 1,
    borderColor: '#dce2e9',
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  headerText: { gap: 4, flex: 1 },
  eyebrow: { color: BLUE, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  heading: { color: INK, fontSize: 25, lineHeight: 32, fontWeight: '800' },
  addButton: {
    backgroundColor: BLUE,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  addText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  searchBox: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dce2e9',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: INK,
    fontSize: 15,
    paddingVertical: 10,
  },
  empty: {
    borderRadius: 24,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e1e7eb',
    padding: 24,
    gap: 10,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#eaf2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: INK, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  emptyBody: { color: '#637084', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  emptyAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  emptyActionText: { color: BLUE, fontWeight: '700', fontSize: 15 },
  list: { gap: 12 },
  card: {
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e1e7eb',
    padding: 16,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: INK, fontSize: 17, fontWeight: '700', flex: 1 },
  cardPreview: { color: '#354257', fontSize: 14, lineHeight: 21 },
  cardDate: { color: '#637084', fontSize: 12 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: '#17283f99',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSurface: {
    width: '100%',
    maxWidth: 680,
    height: '85%',
    borderRadius: 28,
    backgroundColor: '#fff',
    overflow: 'hidden',
    gap: 8,
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: '#edf0f4',
  },
  modalTopActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconPill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#eef2f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBanner: {
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#fff5f6',
    borderLeftWidth: 3,
    borderColor: '#bd2938',
    gap: 10,
  },
  editorBody: {
    padding: 20,
    paddingBottom: 40,
    gap: 12,
    flexGrow: 1,
  },
  titleInput: {
    color: INK,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    paddingVertical: 4,
  },
  editorMeta: {
    color: '#637084',
    fontSize: 12,
  },
  contentInput: {
    color: '#354257',
    fontSize: 16,
    lineHeight: 25,
    minHeight: 240,
    textAlignVertical: 'top',
    flex: 1,
  },
});