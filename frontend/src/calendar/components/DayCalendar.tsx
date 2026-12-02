import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { activityTime } from '../dates';
import { HOUR_HEIGHT, MIN_CARD_HEIGHT, TIMELINE_HEIGHT, layoutTimedActivities } from '../dayTimelineLayout';
import type { CalendarActivity } from '../model';

const AXIS_WIDTH = 58;
const MIN_LANE_WIDTH = 108;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export default function DayCalendar({ date, activities, onOpenActivity, onAddHour }: {
  date: Date;
  activities: CalendarActivity[];
  onOpenActivity(activity: CalendarActivity): void;
  onAddHour(hour: number): void;
}) {
  const { width } = useWindowDimensions();
  const [viewportWidth, setViewportWidth] = useState(Math.max(180, width - AXIS_WIDTH - 32));
  const allDay = useMemo(() => activities.filter(activity => activity.allDay), [activities]);
  const layout = useMemo(() => layoutTimedActivities(date, activities), [date, activities]);
  const contentWidth = Math.max(viewportWidth, layout.maxColumns * MIN_LANE_WIDTH);
  const needsHorizontalScroll = contentWidth > viewportWidth + 1;

  return <View style={styles.calendar}>
    {allDay.length > 0 && <View style={styles.allDay}>
      <Text style={styles.allDayLabel}>All day</Text>
      <View style={styles.allDayContent}>{allDay.map(activity => <Pressable key={activity.id}
        accessibilityRole="button" accessibilityLabel={`Open ${activity.title}`}
        onPress={() => onOpenActivity(activity)} style={styles.allDayActivity}>
        <Text style={styles.activityTitle} numberOfLines={2}>{activity.title}</Text>
      </Pressable>)}</View>
    </View>}

    {needsHorizontalScroll && <Text style={styles.scrollHint}>Swipe sideways to see overlapping activities.</Text>}

    <View style={styles.timeline}>
      <View style={styles.axis}>
        {HOURS.map(hour => <Pressable key={hour} accessibilityRole="button"
          accessibilityLabel={`Add activity at ${String(hour).padStart(2, '0')}:00`}
          onPress={() => onAddHour(hour)} style={[styles.axisHour, { height: HOUR_HEIGHT }]}>
          <Text style={styles.hourText}>{String(hour).padStart(2, '0')}:00</Text>
          <Text style={styles.addText}>+ Add</Text>
        </Pressable>)}
        <View style={{ height: MIN_CARD_HEIGHT }} />
      </View>

      <ScrollView horizontal style={styles.scroller}
        contentContainerStyle={{ width: contentWidth }}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0) setViewportWidth(current => Math.abs(current - next) < 1 ? current : next);
        }}
        showsHorizontalScrollIndicator={needsHorizontalScroll}>
        <View style={[styles.canvas, { width: contentWidth, height: TIMELINE_HEIGHT }]}>
          {HOURS.map(hour => <Pressable key={hour} accessibilityRole="button"
            accessibilityLabel={`Add activity in ${String(hour).padStart(2, '0')}:00 hour`}
            onPress={() => onAddHour(hour)}
            style={[styles.hourBackground, { top: hour * HOUR_HEIGHT, height: HOUR_HEIGHT }]} />)}

          {layout.blocks.map(block => {
            const laneWidth = Math.max(MIN_LANE_WIDTH, viewportWidth / block.columns);
            const showTime = block.height >= 54;
            return <Pressable key={block.activity.id} accessibilityRole="button"
              accessibilityLabel={`Open ${block.activity.title}, ${activityTime(block.activity)}`}
              onPress={() => onOpenActivity(block.activity)}
              style={[styles.activity, {
                top: block.top + 2,
                height: Math.max(28, block.height - 4),
                left: block.lane * laneWidth + 4,
                width: laneWidth - 8,
              }]}>
              <Text style={styles.activityTitle} numberOfLines={block.height >= 74 ? 2 : 1}>
                {block.activity.title}
              </Text>
              {showTime && <Text style={styles.activityTime} numberOfLines={block.height >= 95 ? 2 : 1}>
                {timeLabel(block.activity, date)}
              </Text>}
            </Pressable>;
          })}
        </View>
      </ScrollView>
    </View>
  </View>;
}

function timeLabel(activity: CalendarActivity, date: Date): string {
  const starts = new Date(activity.startsAt);
  const ends = new Date(activity.endsAt);
  if (starts.toDateString() === date.toDateString()) return activityTime(activity);
  return ends.toDateString() === date.toDateString()
    ? `Continues until ${ends.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
    : 'Continues today';
}

const styles = StyleSheet.create({
  calendar: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16,
    overflow: 'hidden' },
  allDay: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#E2E8F0',
    backgroundColor: '#F7F9FC', paddingVertical: 8 },
  allDayLabel: { width: AXIS_WIDTH, color: '#64748B', fontSize: 11, fontWeight: '700',
    textAlign: 'center', paddingTop: 7 },
  allDayContent: { flex: 1, paddingRight: 6, gap: 5 },
  allDayActivity: { backgroundColor: '#EAF3FF', borderLeftWidth: 3, borderColor: '#0065EB',
    borderRadius: 7, padding: 8 },
  scrollHint: { color: '#536780', backgroundColor: '#F7F9FC', fontSize: 11,
    paddingHorizontal: 10, paddingVertical: 7 },
  timeline: { flexDirection: 'row' },
  axis: { width: AXIS_WIDTH, borderRightWidth: 1, borderColor: '#E2E8F0' },
  axisHour: { borderTopWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', paddingTop: 9 },
  hourText: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  addText: { color: '#0065EB', fontSize: 10, fontWeight: '700', marginTop: 5 },
  scroller: { flex: 1 },
  canvas: { position: 'relative' },
  hourBackground: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1,
    borderColor: '#EDF1F5' },
  activity: { position: 'absolute', zIndex: 1, backgroundColor: '#EAF3FF',
    borderLeftWidth: 3, borderColor: '#0065EB', borderRadius: 7,
    paddingHorizontal: 7, paddingVertical: 5, overflow: 'hidden' },
  activityTitle: { color: '#14365C', fontWeight: '700', fontSize: 12 },
  activityTime: { color: '#526A85', fontSize: 10, marginTop: 3 },
});
