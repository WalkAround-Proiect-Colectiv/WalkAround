import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activityTime } from '../dates';
import type { CalendarActivity } from '../model';

export default function DayCalendar({ date, activities, onOpenActivity }: {
  date: Date;
  activities: CalendarActivity[];
  onOpenActivity(activity: CalendarActivity): void;
}) {
  const allDay = activities.filter(activity => activity.allDay);
  const timed = activities.filter(activity => !activity.allDay);

  return <View style={styles.calendar}>
    {allDay.length > 0 && <View style={styles.allDay}>
      <Text style={styles.hourLabel}>All day</Text>
      <View style={styles.hourContent}>{allDay.map(activity => <ActivityButton key={activity.id}
        activity={activity} date={date} onOpen={() => onOpenActivity(activity)} />)}</View>
    </View>}
    {Array.from({ length: 24 }, (_, hour) => {
      const entries = timed.filter(activity => {
        const starts = new Date(activity.startsAt);
        const ends = new Date(activity.endsAt);
        return starts.toDateString() === date.toDateString()
          ? starts.getHours() === hour
          : ends > new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour)
            && hour === 0;
      });
      return <View key={hour} style={styles.hourRow}>
        <Text style={styles.hourLabel}>{String(hour).padStart(2, '0')}:00</Text>
        <View style={styles.hourContent}>{entries.map(activity => <ActivityButton key={activity.id}
          activity={activity} date={date} onOpen={() => onOpenActivity(activity)} />)}</View>
      </View>;
    })}
  </View>;
}

function ActivityButton({ activity, date, onOpen }: { activity: CalendarActivity; date: Date; onOpen(): void }) {
  const starts = new Date(activity.startsAt);
  const ends = new Date(activity.endsAt);
  const continuing = starts.toDateString() !== date.toDateString();
  const timeLabel = continuing && !activity.allDay
    ? ends.toDateString() === date.toDateString()
      ? `Continues until ${ends.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
      : 'Continues today'
    : activityTime(activity);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${activity.title}`}
    onPress={onOpen} style={styles.activity}>
    <Text style={styles.activityTitle}>{activity.title}</Text>
    <Text style={styles.activityTime}>{timeLabel}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  calendar: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, overflow: 'hidden' },
  allDay: { flexDirection: 'row', minHeight: 55, borderBottomWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F7F9FC' },
  hourRow: { flexDirection: 'row', minHeight: 62, borderBottomWidth: 1, borderColor: '#EDF1F5' },
  hourLabel: { width: 65, color: '#64748B', fontSize: 11, fontWeight: '600', paddingTop: 10, textAlign: 'center' },
  hourContent: { flex: 1, borderLeftWidth: 1, borderColor: '#EDF1F5', padding: 5, gap: 4 },
  activity: { backgroundColor: '#EAF3FF', borderLeftWidth: 3, borderColor: '#0065EB', borderRadius: 6, paddingVertical: 6, paddingHorizontal: 9 },
  activityTitle: { color: '#14365C', fontWeight: '700', fontSize: 13 },
  activityTime: { color: '#526A85', fontSize: 11, marginTop: 2 },
});
