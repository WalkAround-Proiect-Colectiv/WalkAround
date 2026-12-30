import AsyncStorage from '@react-native-async-storage/async-storage';

export type JournalEntry = { id: string; title: string; place: string; note: string; createdAt: string; updatedAt: string };
export type JournalDraft = Pick<JournalEntry, 'title' | 'place' | 'note'>;

const keyFor = (owner: string | null) => `walkaround.journal.v1.${owner ?? 'guest'}`;

export async function loadEntries(owner: string | null): Promise<JournalEntry[]> {
  const raw = await AsyncStorage.getItem(keyFor(owner));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item): item is JournalEntry => Boolean(item) && typeof item.id === 'string' && typeof item.title === 'string'
    && typeof item.place === 'string' && typeof item.note === 'string' && typeof item.createdAt === 'string')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveEntries(owner: string | null, entries: JournalEntry[]): Promise<void> {
  await AsyncStorage.setItem(keyFor(owner), JSON.stringify(entries));
}

export function applyDraft(entries: JournalEntry[], draft: JournalDraft, editingId: string | null, now = new Date()): JournalEntry[] {
  const stamp = now.toISOString();
  const clean = { title: draft.title.trim(), place: draft.place.trim(), note: draft.note.trim() };
  if (editingId) return entries.map(entry => entry.id === editingId ? { ...entry, ...clean, updatedAt: stamp } : entry);
  const id = `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return [{ id, ...clean, createdAt: stamp, updatedAt: stamp }, ...entries];
}
