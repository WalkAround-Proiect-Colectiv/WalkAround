import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, Clock3, Image as ImageIcon, MapPin, Pencil, Plus, Tag, Trash2, X } from 'lucide-react-native';
import { isSafeImageUrl, journalError, type JournalDay, type JournalTrip } from './api';
import { dateLabel } from './dates';
import RichStory from './RichStory';
import { JournalStoryLayout } from './JournalStoryMedia';
import { parseStory } from './richText';

const INK = '#202632';
const BLUE = '#0065EB';

function dayNumber(start: string, date: string) {
  const first = Date.parse(`${start}T00:00:00Z`);
  const current = Date.parse(`${date}T00:00:00Z`);
  return Math.round((current - first) / 86_400_000) + 1;
}

function photo(day: JournalDay, full = false) {
  if (full && isSafeImageUrl(day.coverImageUrl)) return day.coverImageUrl;
  if (isSafeImageUrl(day.coverThumbnailUrl)) return day.coverThumbnailUrl;
  if (isSafeImageUrl(day.coverImageUrl)) return day.coverImageUrl;
  return null;
}

export default function JournalTimeline({ trip, days, onAdd, onEdit, onDelete }: {
  trip: JournalTrip;
  days: JournalDay[];
  onAdd(): void;
  onEdit(day: JournalDay): void;
  onDelete(day: JournalDay): Promise<void>;
}) {
  const [selected, setSelected] = useState<JournalDay | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const ordered = [...days].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));

  function close() {
    if (deleting) return;
    setSelected(null);
    setConfirmingDelete(false);
    setDeleteError(null);
  }

  async function deleteSelected() {
    if (!selected || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(selected);
      setSelected(null);
      setConfirmingDelete(false);
    } catch (failure) {
      setDeleteError(journalError(failure));
    } finally {
      setDeleting(false);
    }
  }

  return <View style={timeline.section}>
    <View style={timeline.header}>
      <View style={timeline.headerText}>
        <Text style={timeline.eyebrow}>THE JOURNEY</Text>
        <Text accessibilityRole="header" style={timeline.heading}>Days to remember</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a journal day" onPress={onAdd} style={timeline.addButton}>
        <Plus size={19} color="#fff" /><Text style={timeline.addText}>Add day</Text>
      </Pressable>
    </View>

    {ordered.length === 0 && <View style={timeline.empty}>
      <View style={timeline.emptyIcon}><ImageIcon size={28} color={BLUE} /></View>
      <Text style={timeline.emptyTitle}>Your story begins here</Text>
      <Text style={timeline.emptyBody}>Add the first day of your story. A title is all you need to begin.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Create the first journal day" onPress={onAdd} style={timeline.emptyAction}>
        <Plus size={18} color={BLUE} /><Text style={timeline.emptyActionText}>Create first day</Text>
      </Pressable>
    </View>}

    {ordered.length > 0 && <View style={timeline.stream}>
      {ordered.map((day, index) => {
        const date = day.occurredAt.slice(0, 10);
        const image = photo(day);
        return <View key={day.id} style={timeline.moment}>
          <View style={timeline.rail}>
            <View style={timeline.node}><Text style={timeline.nodeText}>{dayNumber(trip.startDate, date)}</Text></View>
            {index < ordered.length - 1 && <View style={timeline.line} />}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Read day ${dayNumber(trip.startDate, date)}: ${day.title}`}
            onPress={() => { setSelected(day); setConfirmingDelete(false); setDeleteError(null); }} style={timeline.card}>
            {image ? <Image source={{ uri: image }} style={timeline.cardImage} resizeMode="cover" />
              : <View style={timeline.imageFallback}><ImageIcon size={34} color="#92add4" /></View>}
            <View style={timeline.cardBody}>
              <Text style={timeline.dateTag}>DAY {dayNumber(trip.startDate, date)} · {dateLabel(date)}</Text>
              <Text style={timeline.cardTitle}>{day.title}</Text>
              {day.tags?.length > 0 && <View style={timeline.tags}>
                {day.tags.slice(0, 3).map(tag => <Text key={tag} style={timeline.tag}>{tag}</Text>)}
                {day.tags.length > 3 && <Text style={timeline.moreTags}>+{day.tags.length - 3}</Text>}
              </View>}
              <View style={timeline.meta}>
                {!!day.locationName && <><MapPin size={16} color={BLUE} />
                  <Text style={timeline.metaText} numberOfLines={1}>{day.locationName}</Text>
                  <Text style={timeline.metaDot}>·</Text></>}
                <Text style={timeline.metaText}>{day.occurredAt.slice(11, 16)}</Text>
              </View>
              {!!day.description && <RichStory value={day.description} style={timeline.excerpt} numberOfLines={3} />}
            </View>
          </Pressable>
        </View>;
      })}
    </View>}

    <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={close}>
      <View style={timeline.modalBackdrop}>
        <View style={timeline.modalSurface}>
          <ScrollView contentContainerStyle={timeline.modalContent}>
            <View style={timeline.modalActions}>
              {selected && !confirmingDelete && <View style={timeline.modalActionGroup}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${selected.title}`}
                  onPress={() => { if (selected) onEdit(selected); close(); }} style={timeline.edit}>
                  <Pencil size={17} color={BLUE} /><Text style={timeline.editText}>Edit day</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${selected.title}`}
                  onPress={() => setConfirmingDelete(true)} style={timeline.deleteAction}>
                  <Trash2 size={17} color="#a52236" /><Text style={timeline.deleteActionText}>Delete</Text>
                </Pressable>
              </View>}
              <Pressable accessibilityRole="button" accessibilityLabel="Close day story" disabled={deleting} onPress={close} style={timeline.close}>
                <X size={21} color={INK} />
              </Pressable>
            </View>
            {selected && confirmingDelete && <View style={timeline.confirmation}>
              <Text style={timeline.confirmTitle}>Delete this day?</Text>
              <Text style={timeline.confirmText}>“{selected.title}” and its cover photo will be removed from your journal.</Text>
              {!!deleteError && <Text accessibilityRole="alert" style={timeline.deleteError}>{deleteError}</Text>}
              <View style={timeline.confirmActions}>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel day deletion" disabled={deleting}
                  onPress={() => { setConfirmingDelete(false); setDeleteError(null); }} style={timeline.cancelDelete}>
                  <Text style={timeline.editText}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Confirm day deletion" disabled={deleting}
                  onPress={() => { void deleteSelected(); }} style={timeline.confirmDelete}>
                  <Text style={timeline.confirmDeleteText}>{deleting ? 'Deleting…' : 'Delete day'}</Text>
                </Pressable>
              </View>
            </View>}
            {selected && <>
              {photo(selected, true) && <Image source={{ uri: photo(selected, true)! }} style={timeline.modalImage} resizeMode="cover" />}
              <Text style={timeline.dateTag}>DAY {dayNumber(trip.startDate, selected.occurredAt.slice(0, 10))}</Text>
              <Text accessibilityRole="header" style={timeline.modalTitle}>{selected.title}</Text>
              <View style={timeline.modalMeta}><CalendarDays size={18} color={BLUE} />
                <Text style={timeline.metaText}>{dateLabel(selected.occurredAt.slice(0, 10))}</Text>
                <Clock3 size={18} color={BLUE} /><Text style={timeline.metaText}>{selected.occurredAt.slice(11, 16)}</Text></View>
              {!!selected.locationName && <View style={timeline.modalMeta}><MapPin size={18} color={BLUE} />
                <Text style={timeline.metaText}>{selected.locationName}{selected.locationDetail ? ` · ${selected.locationDetail}` : ''}</Text></View>}
              {selected.tags?.length > 0 && <View style={timeline.modalTags}>
                <Tag size={17} color={BLUE} />
                <View style={timeline.tags}>
                  {selected.tags.map(tag => <Text key={tag} style={timeline.tag}>{tag}</Text>)}
                </View>
              </View>}
              {(!!selected.description || (selected.media?.length ?? 0) > 0) &&
                <JournalStoryLayout document={parseStory(selected.description)} tripId={trip.id}
                  dayId={selected.id} items={selected.media ?? []} />}
            </>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const timeline = StyleSheet.create({
  section: { gap: 20, paddingTop: 16 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  headerText: { gap: 4, flex: 1 }, eyebrow: { color: '#16856a', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  heading: { color: INK, fontSize: 27, lineHeight: 34, fontWeight: '800' },
  addButton: { backgroundColor: BLUE, minHeight: 48, borderRadius: 24, paddingHorizontal: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  empty: { borderRadius: 26, backgroundColor: '#fff', padding: 28, gap: 10, alignItems: 'center' },
  emptyIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#eaf2ff', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: INK, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  emptyBody: { color: '#637084', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  emptyAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  emptyActionText: { color: BLUE, fontWeight: '700', fontSize: 15 },
  stream: { gap: 0 }, moment: { flexDirection: 'row', gap: 12 },
  rail: { width: 38, alignItems: 'center' },
  node: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#dcefe9', borderWidth: 3,
    borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  nodeText: { color: '#146a56', fontSize: 12, fontWeight: '800' },
  line: { flex: 1, minHeight: 26, width: 3, backgroundColor: '#c4e3d8' },
  card: { flex: 1, marginBottom: 22, borderRadius: 24, backgroundColor: '#fff', overflow: 'hidden',
    borderWidth: 1, borderColor: '#e1e7eb' },
  cardImage: { width: '100%', height: 185, backgroundColor: '#eaf2ff' },
  imageFallback: { width: '100%', height: 100, backgroundColor: '#eaf2ff', alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: 18, gap: 9 }, dateTag: { color: '#16856a', fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  cardTitle: { color: INK, fontSize: 23, lineHeight: 29, fontWeight: '800' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { color: '#0053c5', backgroundColor: '#eaf2ff', borderRadius: 12, overflow: 'hidden',
    paddingHorizontal: 9, paddingVertical: 4, fontSize: 12, fontWeight: '700' },
  moreTags: { color: '#637084', paddingVertical: 4, fontSize: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: '#526276', fontSize: 13, flexShrink: 1 }, metaDot: { color: '#8b98a8' },
  excerpt: { color: '#354257', fontSize: 15, lineHeight: 22, marginTop: 3 },
  modalBackdrop: { flex: 1, backgroundColor: '#17283f99', padding: 16, alignItems: 'center', justifyContent: 'center' },
  modalSurface: { width: '100%', maxWidth: 650, maxHeight: '90%', borderRadius: 28, backgroundColor: '#fff', overflow: 'hidden' },
  modalContent: { padding: 20, gap: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalActionGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1 },
  edit: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row',
    alignItems: 'center', gap: 8, backgroundColor: '#eaf2ff' },
  editText: { color: BLUE, fontWeight: '700' },
  deleteAction: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row',
    alignItems: 'center', gap: 8, backgroundColor: '#fff0f2' },
  deleteActionText: { color: '#a52236', fontWeight: '700' },
  confirmation: { borderRadius: 20, padding: 18, gap: 10, backgroundColor: '#fff0f2' },
  confirmTitle: { color: INK, fontSize: 18, fontWeight: '800' },
  confirmText: { color: '#354257', fontSize: 14, lineHeight: 21 },
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  cancelDelete: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center' },
  confirmDelete: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: '#bd2938',
    alignItems: 'center', justifyContent: 'center' },
  confirmDeleteText: { color: '#fff', fontWeight: '700' },
  deleteError: { color: '#a52236', fontSize: 14 },
  close: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#eef2f6', marginLeft: 'auto',
    alignItems: 'center', justifyContent: 'center' },
  modalImage: { width: '100%', height: 230, borderRadius: 20 },
  modalTitle: { color: INK, fontSize: 30, lineHeight: 36, fontWeight: '800' },
  modalMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  modalTags: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
});
