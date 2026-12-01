import { useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Clock3, X } from 'lucide-react-native';
import type { CreateCalendarActivity } from '../api/activities';
import ClockPicker from './ClockPicker';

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
  const [startHour, setStartHour] = useState(9);
  const [startMinute, setStartMinute] = useState(0);
  const [endHour, setEndHour] = useState(10);
  const [endMinute, setEndMinute] = useState(0);
  const [activeTime, setActiveTime] = useState<'start' | 'end' | null>(null);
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

    const startH = fixedHour ? selectedHour : startHour;
    const endH = fixedHour ? (selectedHour + 1) % 24 : endHour;
    const startM = startMinute;
    const endM = endMinute;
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

  function applyTime(hour: number, minute: number) {
    if (activeTime === 'start') {
      if (!fixedHour) setStartHour(hour);
      setStartMinute(minute);
    } else {
      if (!fixedHour) setEndHour(hour);
      setEndMinute(minute);
    }
    setActiveTime(null);
  }

  const displayedStartHour = fixedHour ? selectedHour : startHour;
  const displayedEndHour = fixedHour ? (selectedHour + 1) % 24 : endHour;

  function dismiss() {
    if (activeTime) setActiveTime(null);
    else onClose();
  }

  function openTime(which: 'start' | 'end') {
    Keyboard.dismiss();
    setActiveTime(which);
  }

  return <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel={activeTime ? 'Close clock picker' : 'Close activity form'}
        onPress={dismiss} style={styles.backdrop} />
      <View style={styles.card}>
        {activeTime ? <ClockPicker label={activeTime === 'start' ? 'Start time' : 'End time'}
          hour={activeTime === 'start' ? displayedStartHour : displayedEndHour}
          minute={activeTime === 'start' ? startMinute : endMinute}
          minuteOnly={fixedHour} onConfirm={applyTime} onCancel={() => setActiveTime(null)} />
          : <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
          <View style={styles.timeRow}>
            <TimeButton label="Start" hour={displayedStartHour} minute={startMinute}
              onPress={() => openTime('start')} />
            <TimeButton label="End" hour={displayedEndHour} minute={endMinute}
              onPress={() => openTime('end')} />
          </View>
          {!fixedHour && <Text style={styles.helper}>An earlier end time means the next day.</Text>}
          {fixedHour && selectedHour === 23 && <Text style={styles.helper}>Ends the next day.</Text>}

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
        </ScrollView>}
      </View>
    </View>
  </Modal>;
}

function TimeButton({ label, hour, minute, onPress }: {
  label: string;
  hour: number;
  minute: number;
  onPress(): void;
}) {
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()} time, ${time}`}
    onPress={onPress} style={styles.timeButton}>
    <Text style={styles.timeButtonLabel}>{label}</Text>
    <View style={styles.timeButtonValue}><Clock3 size={18} color="#0065EB" />
      <Text style={styles.timeButtonText}>{time}</Text></View>
  </Pressable>;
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
  timeRow: { flexDirection: 'row', gap: 10 },
  timeButton: { flex: 1, borderWidth: 1, borderColor: '#D5DFEA', borderRadius: 11, padding: 10, backgroundColor: '#fff' },
  timeButtonLabel: { color: '#64748B', fontSize: 11, marginBottom: 5 },
  timeButtonValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  timeButtonText: { color: '#202632', fontSize: 18, fontWeight: '700' },
  setting: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingText: { color: '#263241', fontSize: 14, fontWeight: '600' },
  error: { color: '#C62131', fontSize: 13, lineHeight: 18 },
  saveButton: { backgroundColor: '#0065EB', borderRadius: 12, minHeight: 46, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  disabled: { opacity: 0.6 },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
