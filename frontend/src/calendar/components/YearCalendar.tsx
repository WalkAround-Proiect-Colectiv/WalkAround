import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { dayKey, monthDays, WEEKDAYS } from '../dates';
import type { CalendarActivity } from '../model';

const HEAT = ['#F3F6FA', '#D9E9FF', '#A9CEFF', '#6FA8F9', '#0065EB'];

export default function YearCalendar({ year, selectedDate, activities, onSelectDate }: {
  year: number;
  selectedDate: Date;
  activities: Map<string, CalendarActivity[]>;
  onSelectDate(date: Date): void;
}) {
  const { width } = useWindowDimensions();
  const columns = width >= 980 ? 4 : width >= 680 ? 3 : 2;
  const cardWidth = Math.min(960, width - 32) / columns - 8;
  const today = dayKey(new Date());

  return <View style={styles.grid}>
    {Array.from({ length: 12 }, (_, month) => <View key={month} style={[styles.month, { width: cardWidth }]}>
      <Text style={styles.monthTitle}>{new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long' })}</Text>
      <View style={styles.days}>
        {WEEKDAYS.map((day, index) => <Text key={index} style={styles.weekday}>{day.slice(0, 1)}</Text>)}
        {monthDays(year, month).map((date, index) => {
          if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
          const key = dayKey(date);
          const count = activities.get(key)?.length ?? 0;
          return <Pressable key={key} accessibilityRole="button"
            accessibilityLabel={`Add activity on ${date.toDateString()}, ${count} activities`}
            onPress={() => onSelectDate(date)}
            style={[styles.cell, styles.day, { backgroundColor: HEAT[Math.min(count, 4)] },
              key === dayKey(selectedDate) && styles.selected, key === today && styles.today]}>
            <Text style={[styles.dayText, count >= 4 && styles.highDensityText]}>{date.getDate()}</Text>
          </Pressable>;
        })}
      </View>
    </View>)}
    <View style={styles.legend}>
      <Text style={styles.legendText}>Fewer activities</Text>
      {HEAT.map(color => <View key={color} style={[styles.legendSwatch, { backgroundColor: color }]} />)}
      <Text style={styles.legendText}>More</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  month: { backgroundColor: '#fff', borderColor: '#E2E8F0', borderWidth: 1, borderRadius: 16, padding: 9 },
  monthTitle: { color: '#202632', fontWeight: '700', fontSize: 14, marginBottom: 8 },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.285%', textAlign: 'center', color: '#7D8999', fontSize: 10, marginBottom: 3 },
  cell: { width: '14.285%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: 6, borderWidth: 1, borderColor: '#fff' },
  selected: { borderColor: '#23012C', borderWidth: 2 },
  today: { borderColor: '#0065EB', borderWidth: 2 },
  dayText: { color: '#263241', fontSize: 10, fontWeight: '600' },
  highDensityText: { color: '#fff' },
  legend: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 12 },
  legendText: { color: '#66758A', fontSize: 11, marginHorizontal: 3 },
  legendSwatch: { width: 15, height: 15, borderRadius: 4 },
});
