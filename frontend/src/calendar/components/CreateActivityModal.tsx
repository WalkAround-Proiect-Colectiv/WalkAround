import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { CreateCalendarActivity } from '../api/activities';

export interface ActivitySlot {
  date: Date;
  hour?: number;
}

export default function CreateActivityModal({ slot, onSave, onClose }: {
  slot: ActivitySlot;
  onSave(activity: CreateCalendarActivity): Promise<void>;
  onClose(): void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startHour, setStartHour] = useState('09');
  const [startMinute, setStartMinute] = useState('00');
  const [endHour, setEndHour] = useState('10');
  const [endMinute, setEndMinute] = useState('00');
  const [inApp, setInApp] = useState(false);
  const [email, setEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fixedHour = slot.hour !== undefined;
  const selectedHour = slot.hour ?? 0;
  const dateLabel = slot.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  async function save() {
    if (saving) return;
    const cleanedTitle = title.trim();
    if (!cleanedTitle || cleanedTitle.length > 160 || description.length > 2000) {
      setError('Enter a title of up to 160 characters and a description of up to 2,000 characters.');
      return;
    }

    const startH = fixedHour ? selectedHour : Number(startHour);
    const endH = fixedHour ? (selectedHour + 1) % 24 : Number(endHour);
    const startM = Number(startMinute);
    const endM = Number(endMinute);
    if (!validPart(startH, 23, fixedHour ? String(startH) : startHour)
      || !validPart(endH, 23, fixedHour ? String(endH) : endHour)
      || !validPart(startM, 59, startMinute) || !validPart(endM, 59, endMinute)) {
      setError('Enter valid hours (00–23) and minutes (00–59).');
      return;
    }

    const nextDay = fixedHour ? selectedHour === 23
      : endH < startH || (endH === startH && endM <= startM);
    const { date } = slot;
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), startH, startM);
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + (nextDay ? 1 : 0), endH, endM);
    if (start.getHours() !== startH || start.getMinutes() !== startM
      || end.getHours() !== endH || end.getMinutes() !== endM || end.getTime() <= start.getTime()) {
      setError('The selected time is not valid on this date.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: cleanedTitle,
        description: description.trim() || null,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        reminders: { inApp, email },
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this activity.');
    } finally {
      setSaving(false);
    }
  }

  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close activity form" onPress={onClose} style={styles.backdrop} />
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <View style={styles.headingText}><Text style={styles.eyebrow}>NEW ACTIVITY</Text>
              <Text style={styles.title}>Add to calendar</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close activity form" onPress={onClose} style={styles.close}>
              <X size={20} color="#64748B" />
            </Pressable>
          </View>
          <Text style={styles.dateText}>{dateLabel}</Text>

          <Text style={styles.label}>Title</Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={160} placeholder="What are you planning?"
            placeholderTextColor="#8B98AA" style={styles.input} accessibilityLabel="Activity title" />
          <Text style={styles.label}>Description (optional)</Text>
          <TextInput value={description} onChangeText={setDescription} maxLength={2000} multiline
            placeholder="Add details" placeholderTextColor="#8B98AA" style={[styles.input, styles.description]}
            accessibilityLabel="Activity description" />

          <Text style={styles.label}>Time</Text>
          {fixedHour
            ? <><View style={styles.timeRow}>
                <TimePart label="Start minute" value={startMinute} onChange={setStartMinute} />
                <TimePart label="End minute" value={endMinute} onChange={setEndMinute} />
              </View>
              <Text style={styles.helper}>From {String(selectedHour).padStart(2, '0')}:{startMinute.padStart(2, '0')} to {String((selectedHour + 1) % 24).padStart(2, '0')}:{endMinute.padStart(2, '0')}{selectedHour === 23 ? ' next day' : ''}</Text></>
            : <><Text style={styles.helper}>An earlier end time means the next day.</Text>
              <View style={styles.timeRow}>
                <TimePart label="Start hour" value={startHour} onChange={setStartHour} />
                <TimePart label="Start minute" value={startMinute} onChange={setStartMinute} />
                <Text style={styles.timeDivider}>to</Text>
                <TimePart label="End hour" value={endHour} onChange={setEndHour} />
                <TimePart label="End minute" value={endMinute} onChange={setEndMinute} />
              </View></>}

          <Text style={styles.label}>Notifications (coming soon)</Text>
          <View style={styles.setting}><Text style={styles.settingText}>In-app</Text>
            <Switch value={inApp} onValueChange={setInApp} /></View>
          <View style={styles.setting}><Text style={styles.settingText}>Email</Text>
            <Switch value={email} onValueChange={setEmail} /></View>
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Save activity" disabled={saving}
            onPress={save} style={[styles.saveButton, saving && styles.disabled]}>
            <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save activity'}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

function TimePart({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  return <View style={styles.timePart}>
    <Text style={styles.timeLabel}>{label}</Text>
    <TextInput value={value} onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 2))}
      keyboardType="number-pad" maxLength={2} style={styles.timeInput} accessibilityLabel={label} />
  </View>;
}

function validPart(value: number, max: number, raw: string): boolean {
  return /^\d{1,2}$/.test(raw) && Number.isInteger(value) && value >= 0 && value <= max;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20, 32, 52, 0.56)' },
  card: { width: '100%', maxWidth: 500, maxHeight: '90%', backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden' },
  content: { padding: 20, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headingText: { flex: 1 },
  eyebrow: { color: '#0065EB', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  title: { color: '#202632', fontSize: 23, fontWeight: '800' },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#F3F6FA' },
  dateText: { color: '#435065', fontSize: 14, marginBottom: 8 },
  label: { color: '#202632', fontSize: 13, fontWeight: '700', marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#D5DFEA', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, color: '#202632', fontSize: 14, backgroundColor: '#fff' },
  description: { minHeight: 75, textAlignVertical: 'top' },
  helper: { color: '#64748B', fontSize: 12, lineHeight: 18 },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, flexWrap: 'wrap' },
  timePart: { minWidth: 62, flexGrow: 1 },
  timeLabel: { color: '#64748B', fontSize: 10, marginBottom: 4 },
  timeInput: { borderWidth: 1, borderColor: '#D5DFEA', borderRadius: 10, paddingVertical: 9, textAlign: 'center', color: '#202632', fontSize: 16, fontWeight: '700' },
  timeDivider: { color: '#64748B', fontSize: 12, paddingBottom: 12 },
  setting: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingText: { color: '#263241', fontSize: 14, fontWeight: '600' },
  error: { color: '#C62131', fontSize: 13, lineHeight: 18 },
  saveButton: { backgroundColor: '#0065EB', borderRadius: 12, minHeight: 46, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  disabled: { opacity: 0.6 },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
