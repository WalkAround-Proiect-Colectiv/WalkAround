import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { addDays, dayKey, indexActivities, startOfDay } from '../dates';
import type { CalendarActivity, CalendarReminderSettings, CalendarView } from '../model';
import { createCalendarActivity, listCalendarActivities, updateCalendarReminders,
  type CreateCalendarActivity } from '../api/activities';
import { subscribeToCalendarChanges } from '../liveCalendar';
import ActivityDetailsModal from '../components/ActivityDetailsModal';
import CreateActivityModal from '../components/CreateActivityModal';
import type { ActivitySlot } from '../components/CreateActivityModal';
import DayCalendar from '../components/DayCalendar';
import MonthCalendar from '../components/MonthCalendar';
import YearCalendar from '../components/YearCalendar';

const BLUE = '#0065EB';
const VIEWS: CalendarView[] = ['year', 'month', 'day'];
const EMPTY_ACTIVITIES: CalendarActivity[] = [];

export default function CalendarScreen({ activities = EMPTY_ACTIVITIES, onReminderChange }: {
  activities?: CalendarActivity[];
  onReminderChange?(activityId: string, settings: CalendarReminderSettings): void | Promise<void>;
}) {
  const router = useRouter();
  const { activityId, startsAt } = useLocalSearchParams<{ activityId?: string; startsAt?: string }>();
  const insets = useSafeAreaInsets();
  const openedTarget = useRef<string | null>(null);
  const [focusDate, setFocusDate] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>('year');
  const [openedActivity, setOpenedActivity] = useState<CalendarActivity | null>(null);
  const [createSlot, setCreateSlot] = useState<ActivitySlot | null>(null);
  const [storedActivities, setStoredActivities] = useState<CalendarActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [reminderOverrides, setReminderOverrides] = useState<Record<string, CalendarReminderSettings>>({});
  const displayedActivities = useMemo(() => [
    ...storedActivities, ...activities,
  ], [storedActivities, activities]);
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

  useEffect(() => {
    if (!activityId || !startsAt || !Number.isFinite(Date.parse(startsAt))) return;
    const targetKey = `${activityId}:${startsAt}`;
    if (openedTarget.current === targetKey) return;
    openedTarget.current = targetKey;
    setFocusDate(new Date(startsAt));
    setView('day');
  }, [activityId, startsAt]);

  useEffect(() => {
    if (!activityId || !startsAt || loading || loadError) return;
    const match = storedActivities.find(activity => activity.id === activityId);
    if (match) setOpenedActivity(match);
  }, [activityId, startsAt, storedActivities, loading, loadError]);

  useEffect(() => subscribeToCalendarChanges(() => setReloadKey(value => value + 1)), []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setReloadKey(value => value + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    listCalendarActivities(startOfDay(range.first), addDays(range.last, 1))
      .then(rows => { if (active) setStoredActivities(rows); })
      .catch(() => { if (active) setLoadError('Could not load activities. Tap to retry.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [range, reloadKey]);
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

  async function changeReminders(settings: CalendarReminderSettings) {
    if (!openedActivity) return;
    if (storedActivities.some(activity => activity.id === openedActivity.id)) {
      const saved = await updateCalendarReminders(openedActivity.id, settings);
      setStoredActivities(current => current.map(activity => activity.id === saved.id ? saved : activity));
      setOpenedActivity(saved);
      return;
    }
    await onReminderChange?.(openedActivity.id, settings);
    setReminderOverrides(current => ({ ...current, [openedActivity.id]: settings }));
  }

  async function saveActivity(activity: CreateCalendarActivity) {
    const saved = await createCalendarActivity(activity);
    setStoredActivities(current => [...current, saved]);
    setCreateSlot(null);
    setReloadKey(value => value + 1);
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

      <Pressable accessibilityRole="button" accessibilityLabel={`Add activity on ${focusDate.toDateString()}`}
        onPress={() => setCreateSlot({ date: focusDate })} style={styles.addButton}>
        <Plus size={18} color="#fff" />
        <Text style={styles.addButtonText}>Add activity for {focusDate.toLocaleDateString(undefined, {
          month: 'short', day: 'numeric',
        })}</Text>
      </Pressable>

      <Text style={styles.hint}>{view === 'day'
        ? 'Tap an activity for details, or choose an hour to add one.'
        : 'Tap a day to view its activities.'}</Text>
      {loading && <ActivityIndicator color={BLUE} accessibilityLabel="Loading calendar activities" />}
      {loadError && <Pressable accessibilityRole="button" accessibilityLabel="Retry loading calendar activities"
        onPress={() => setReloadKey(value => value + 1)} style={styles.loadError}>
        <Text style={styles.loadErrorText}>{loadError}</Text>
      </Pressable>}

      {view === 'year' && <YearCalendar year={year} selectedDate={focusDate} activities={indexed}
        onSelectDate={date => { setFocusDate(date); setView('day'); }} />}
      {view === 'month' && <MonthCalendar year={year} month={month} selectedDate={focusDate}
        activities={indexed} onSelectDate={date => { setFocusDate(date); setView('day'); }}
        onOpenActivity={setOpenedActivity} />}
      {view === 'day' && <DayCalendar date={focusDate} activities={indexed.get(focusKey) ?? []}
        onOpenActivity={setOpenedActivity} onAddHour={hour => setCreateSlot({ date: focusDate, hour })} />}

      {indexed.size === 0 && !loading && !loadError &&
        <View style={styles.footer}><Text style={styles.footerText}>No activities yet.</Text></View>}
    </ScrollView>
    <ActivityDetailsModal activity={openedActivity}
      reminders={openedActivity ? reminderOverrides[openedActivity.id] ?? openedActivity.reminders : null}
      onChangeReminders={changeReminders} onClose={() => setOpenedActivity(null)} />
    {createSlot && <CreateActivityModal slot={createSlot} onSave={saveActivity} onClose={() => setCreateSlot(null)} />}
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
  addButton: { alignSelf: 'center', minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: BLUE, borderRadius: 13, paddingHorizontal: 18 },
  addButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  hint: { color: '#64748B', fontSize: 12, textAlign: 'center' },
  loadError: { backgroundColor: '#FFF2F2', borderWidth: 1, borderColor: '#FFD4D4', padding: 11, borderRadius: 10 },
  loadErrorText: { color: '#A82432', fontSize: 13, textAlign: 'center' },
  footer: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 7, marginTop: 4 },
  footerText: { color: '#64748B', fontSize: 13, lineHeight: 19 },
});
