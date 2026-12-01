import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Bell, Clock3, Mail, MapPin, X } from 'lucide-react-native';
import { activityTime } from '../dates';
import type { CalendarActivity, CalendarReminderSettings } from '../model';

export default function ActivityDetailsModal({ activity, reminders, onChangeReminders, onClose }: {
  activity: CalendarActivity | null;
  reminders: CalendarReminderSettings | null;
  onChangeReminders(settings: CalendarReminderSettings): Promise<void>;
  onClose(): void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [activity?.id]);
  if (!activity || !reminders) return null;
  const start = new Date(activity.startsAt);
  const end = new Date(activity.endsAt);
  const date = start.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const endDate = end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const dateLabel = start.toDateString() === end.toDateString() ? date : `${date} – ${endDate}`;

  async function change(settings: CalendarReminderSettings) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onChangeReminders(settings);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save notification preferences.');
    } finally {
      setSaving(false);
    }
  }

  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close activity details" onPress={onClose} style={styles.backdrop} />
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topRow}>
            <Text style={styles.source}>{activity.source}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close activity details" onPress={onClose} style={styles.close}>
              <X size={20} color="#64748B" />
            </Pressable>
          </View>
          <Text style={styles.title}>{activity.title}</Text>
          <View style={styles.detail}><Clock3 size={18} color="#0065EB" />
            <Text style={styles.detailText}>{dateLabel}{'\n'}{activityTime(activity)}</Text></View>
          {activity.location && <View style={styles.detail}><MapPin size={18} color="#0065EB" />
            <Text style={styles.detailText}>{activity.location}</Text></View>}
          {activity.description && <Text style={styles.description}>{activity.description}</Text>}
          <View style={styles.separator} />
          <Text style={styles.sectionTitle}>Notifications (coming soon)</Text>
          <View style={styles.setting}>
            <Bell size={18} color="#0065EB" /><Text style={styles.settingText}>In-app</Text>
            <Switch value={reminders.inApp} disabled={saving} onValueChange={inApp => { void change({ ...reminders, inApp }); }}
              trackColor={{ false: '#CBD5E1', true: '#91BEFF' }} thumbColor={reminders.inApp ? '#0065EB' : '#F8FAFC'} />
          </View>
          <View style={styles.setting}>
            <Mail size={18} color="#0065EB" /><Text style={styles.settingText}>Email</Text>
            <Switch value={reminders.email} disabled={saving} onValueChange={email => { void change({ ...reminders, email }); }}
              trackColor={{ false: '#CBD5E1', true: '#91BEFF' }} thumbColor={reminders.email ? '#0065EB' : '#F8FAFC'} />
          </View>
          {error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20, 32, 52, 0.56)' },
  card: { width: '100%', maxWidth: 470, maxHeight: '85%', backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden' },
  content: { padding: 22, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  source: { color: '#0065EB', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  close: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#F3F6FA' },
  title: { color: '#202632', fontSize: 25, fontWeight: '800', marginBottom: 4 },
  detail: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  detailText: { flex: 1, color: '#435065', fontSize: 14, lineHeight: 21 },
  description: { color: '#435065', fontSize: 14, lineHeight: 21, marginTop: 4 },
  separator: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 5 },
  sectionTitle: { color: '#202632', fontSize: 16, fontWeight: '700' },
  error: { color: '#C62131', fontSize: 12, lineHeight: 18 },
  setting: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  settingText: { flex: 1, color: '#263241', fontSize: 14, fontWeight: '600' },
});
