import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { addDays, dayKey, indexActivities } from '../dates';
import { previewActivities } from '../previewActivities';
import type { CalendarActivity, CalendarReminderSettings, CalendarView } from '../model';
import ActivityDetailsModal from '../components/ActivityDetailsModal';
import DayCalendar from '../components/DayCalendar';
import MonthCalendar from '../components/MonthCalendar';
import YearCalendar from '../components/YearCalendar';

const BLUE = '#0065EB';
const VIEWS: CalendarView[] = ['year', 'month', 'day'];
const EMPTY_ACTIVITIES: CalendarActivity[] = [];

export default function CalendarScreen({ activities = EMPTY_ACTIVITIES, onReminderChange }: {
  activities?: CalendarActivity[];
  onReminderChange?(activityId: string, settings: CalendarReminderSettings): void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [focusDate, setFocusDate] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>('year');
  const [showPreview, setShowPreview] = useState(false);
  const [openedActivity, setOpenedActivity] = useState<CalendarActivity | null>(null);
  const [reminderOverrides, setReminderOverrides] = useState<Record<string, CalendarReminderSettings>>({});
  const preview = useMemo(() => previewActivities(new Date()), []);
  const displayedActivities = useMemo(() => showPreview ? [...activities, ...preview] : activities,
    [activities, preview, showPreview]);
  const year = focusDate.getFullYear();
  const month = focusDate.getMonth();
  const day = focusDate.getDate();
  const focusKey = dayKey(focusDate);
  const range = useMemo(() => {
    if (view === 'year') return { first: new Date(year, 0, 1), last: new Date(year, 11, 31) };
    if (view === 'month') return { first: new Date(year, month, 1), last: new Date(year, month + 1, 0) };
    const focusedDay = new Date(year, month, day);
    return { first: focusedDay, last: focusedDay };
  }, [view, year, month, day]);
  const indexed = useMemo(() => indexActivities(displayedActivities, range.first, range.last),
    [displayedActivities, range]);
  const periodTitle = view === 'year' ? String(year)
    : view === 'month' ? focusDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : focusDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  function movePeriod(offset: number) {
    if (view === 'year') setFocusDate(new Date(year + offset, month, 1));
    if (view === 'month') setFocusDate(new Date(year, month + offset, 1));
    if (view === 'day') setFocusDate(addDays(focusDate, offset));
  }

  function selectView(next: CalendarView) {
    setView(next);
  }

  function changeReminders(settings: CalendarReminderSettings) {
    if (!openedActivity) return;
    setReminderOverrides(current => ({ ...current, [openedActivity.id]: settings }));
    onReminderChange?.(openedActivity.id, settings);
  }

  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <ArrowLeft size={21} color="#263241" />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>YOUR SCHEDULE</Text>
          <Text style={styles.title}>Calendar</Text>
        </View>
        <View style={styles.headerIcon}><CalendarDays size={21} color={BLUE} /></View>
      </View>

      <Text style={styles.intro}>A clear view of your plans, all in one place.</Text>

      <View style={styles.tabs}>
        {VIEWS.map(option => <Pressable key={option} accessibilityRole="button"
          accessibilityLabel={`${option} view`} accessibilityState={{ selected: view === option }}
          onPress={() => selectView(option)} style={[styles.tab, view === option && styles.activeTab]}>
          <Text style={[styles.tabText, view === option && styles.activeTabText]}>{option[0].toUpperCase() + option.slice(1)}</Text>
        </Pressable>)}
      </View>

      <View style={styles.periodRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Previous ${view}`} onPress={() => movePeriod(-1)} style={styles.periodButton}>
          <ChevronLeft size={20} color="#263241" />
        </Pressable>
        <Text style={styles.periodTitle} numberOfLines={2}>{periodTitle}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Next ${view}`} onPress={() => movePeriod(1)} style={styles.periodButton}>
          <ChevronRight size={20} color="#263241" />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Go to today" onPress={() => setFocusDate(new Date())} style={styles.todayButton}>
        <Text style={styles.todayButtonText}>Today</Text>
      </Pressable>

      {view === 'year' && <YearCalendar year={year} selectedDate={focusDate} activities={indexed}
        onSelectDate={date => { setFocusDate(date); setView('day'); }} />}
      {view === 'month' && <MonthCalendar year={year} month={month} selectedDate={focusDate}
        activities={indexed} onSelectDate={setFocusDate} onOpenActivity={setOpenedActivity} />}
      {view === 'day' && <DayCalendar date={focusDate} activities={indexed.get(focusKey) ?? []}
        onOpenActivity={setOpenedActivity} />}

      <View style={styles.footer}>
        {displayedActivities.length === 0
          ? <><Text style={styles.footerTitle}>Your calendar is ready</Text>
              <Text style={styles.footerText}>Activities will appear here when app features connect to the calendar.</Text></>
          : showPreview ? <Text style={styles.footerText}>Preview activities are examples and are not saved to your account.</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => setShowPreview(value => !value)} style={styles.previewButton}>
          <Text style={styles.previewButtonText}>{showPreview ? 'Hide preview activities' : 'Preview with sample activities'}</Text>
        </Pressable>
      </View>
    </ScrollView>
    <ActivityDetailsModal activity={openedActivity}
      reminders={openedActivity ? reminderOverrides[openedActivity.id] ?? openedActivity.reminders : null}
      onChangeReminders={changeReminders} onClose={() => setOpenedActivity(null)} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FB' },
  content: { width: '100%', maxWidth: 1000, alignSelf: 'center', paddingHorizontal: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 43, height: 43, backgroundColor: '#fff', borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  headerText: { flex: 1 },
  eyebrow: { color: BLUE, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#202632', fontSize: 27, fontWeight: '800' },
  headerIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
  intro: { color: '#64748B', fontSize: 14 },
  tabs: { flexDirection: 'row', backgroundColor: '#E9EEF5', borderRadius: 14, padding: 4 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  activeTab: { backgroundColor: '#fff', shadowColor: '#23364E', shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  tabText: { color: '#64748B', fontSize: 14, fontWeight: '700' },
  activeTabText: { color: BLUE },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  periodButton: { width: 37, height: 37, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  periodTitle: { flex: 1, textAlign: 'center', color: '#202632', fontSize: 17, fontWeight: '800' },
  todayButton: { alignSelf: 'center', borderWidth: 1, borderColor: '#BCD8FA', backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7 },
  todayButtonText: { color: BLUE, fontSize: 13, fontWeight: '700' },
  footer: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 7, marginTop: 4 },
  footerTitle: { color: '#202632', fontSize: 15, fontWeight: '700' },
  footerText: { color: '#64748B', fontSize: 13, lineHeight: 19 },
  previewButton: { alignSelf: 'flex-start', marginTop: 3, minHeight: 35, justifyContent: 'center' },
  previewButtonText: { color: BLUE, fontSize: 13, fontWeight: '700' },
});
