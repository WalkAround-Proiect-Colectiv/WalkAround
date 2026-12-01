import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activityTime, dayKey, monthDays, WEEKDAYS } from '../dates';
import type { CalendarActivity } from '../model';

export default function MonthCalendar({ year, month, selectedDate, activities, onSelectDate, onOpenActivity }: {
  year: number;
  month: number;
  selectedDate: Date;
  activities: Map<string, CalendarActivity[]>;
  onSelectDate(date: Date): void;
  onOpenActivity(activity: CalendarActivity): void;
}) {
  const today = dayKey(new Date());
  const selected = dayKey(selectedDate);
  const selectedActivities = activities.get(selected) ?? [];

  return <View>
    <View style={styles.grid}>
      {WEEKDAYS.map((day, index) => <Text key={index} style={styles.weekday}>{day.slice(0, 3)}</Text>)}
      {monthDays(year, month).map((date, index) => {
        if (!date) return <View key={`empty-${index}`} style={styles.emptyCell} />;
        const key = dayKey(date);
        const entries = activities.get(key) ?? [];
        return <View key={key} style={[styles.dayCell, key === selected && styles.selectedCell]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Add activity on ${date.toDateString()}`}
            onPress={() => onSelectDate(date)} style={styles.dayBackground} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Add activity on ${date.toDateString()}`}
            onPress={() => onSelectDate(date)} style={styles.dateButton}>
            <Text style={[styles.dateText, key === today && styles.todayText]}>{date.getDate()}</Text>
          </Pressable>
          {entries.slice(0, 2).map(activity => <Pressable key={activity.id} accessibilityRole="button"
            accessibilityLabel={`Open ${activity.title}`} onPress={() => onOpenActivity(activity)} style={styles.activityChip}>
            <Text style={styles.activityText} numberOfLines={1}>{activity.title}</Text>
          </Pressable>)}
          {entries.length > 2 && <Text style={styles.more}>+{entries.length - 2} more</Text>}
        </View>;
      })}
    </View>
    <View style={styles.agenda}>
      <Text style={styles.agendaTitle}>{selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
      {selectedActivities.length === 0
        ? <Text style={styles.emptyText}>No activities on this day.</Text>
        : selectedActivities.map(activity => <Pressable key={activity.id} accessibilityRole="button"
          accessibilityLabel={`Open ${activity.title}`} onPress={() => onOpenActivity(activity)} style={styles.agendaItem}>
          <View style={styles.agendaMarker} />
          <View style={styles.agendaText}><Text style={styles.agendaItemTitle}>{activity.title}</Text>
            <Text style={styles.agendaMeta}>{activityTime(activity)} · {activity.source}</Text></View>
        </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, overflow: 'hidden' },
  weekday: { width: '14.285%', color: '#64748B', textAlign: 'center', fontSize: 11, fontWeight: '700', paddingVertical: 10, backgroundColor: '#F7F9FC' },
  dayCell: { width: '14.285%', height: 80, padding: 3, borderTopWidth: 1, borderRightWidth: 1, borderColor: '#EDF1F5', gap: 2 },
  emptyCell: { width: '14.285%', height: 80, borderTopWidth: 1, borderRightWidth: 1, borderColor: '#EDF1F5', backgroundColor: '#FAFBFD' },
  selectedCell: { backgroundColor: '#EAF3FF' },
  dayBackground: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  dateButton: { width: 27, height: 25, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  dateText: { color: '#202632', fontSize: 12, fontWeight: '700' },
  todayText: { color: '#0065EB' },
  activityChip: { backgroundColor: '#DDEBFF', borderRadius: 4, paddingHorizontal: 3, minHeight: 16, justifyContent: 'center' },
  activityText: { color: '#064DA7', fontSize: 9, fontWeight: '700' },
  more: { color: '#536780', fontSize: 9, paddingLeft: 2 },
  agenda: { marginTop: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, padding: 16, gap: 11 },
  agendaTitle: { color: '#202632', fontSize: 16, fontWeight: '700' },
  emptyText: { color: '#64748B', fontSize: 13 },
  agendaItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  agendaMarker: { width: 4, height: 34, borderRadius: 2, backgroundColor: '#0065EB' },
  agendaText: { flex: 1 },
  agendaItemTitle: { color: '#202632', fontSize: 14, fontWeight: '700' },
  agendaMeta: { color: '#64748B', fontSize: 12, marginTop: 2 },
});
