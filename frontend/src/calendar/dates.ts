import type { CalendarActivity } from './model';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

export function monthDays(year: number, month: number): (Date | null)[] {
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: count }, (_, index) => new Date(year, month, index + 1)),
  ];
}

// Activities occupy [startsAt, endsAt). This keeps a midnight checkout off the next day.
export function indexActivities(activities: CalendarActivity[], first: Date, last: Date): Map<string, CalendarActivity[]> {
  const indexed = new Map<string, CalendarActivity[]>();
  const rangeStart = startOfDay(first).getTime();
  const rangeEnd = addDays(last, 1).getTime();

  for (const activity of activities) {
    const start = new Date(activity.startsAt).getTime();
    const end = new Date(activity.endsAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start
      || start >= rangeEnd || end <= rangeStart) continue;

    const firstActivityDay = startOfDay(new Date(Math.max(start, rangeStart)));
    for (let day = firstActivityDay; day.getTime() < Math.min(end, rangeEnd); day = addDays(day, 1)) {
      const key = dayKey(day);
      const entries = indexed.get(key) ?? [];
      entries.push(activity);
      indexed.set(key, entries);
    }
  }

  for (const entries of indexed.values()) {
    entries.sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime());
  }
  return indexed;
}

export function activityTime(activity: CalendarActivity): string {
  if (activity.allDay) return 'All day';
  const start = new Date(activity.startsAt);
  const end = new Date(activity.endsAt);
  const time = (date: Date) => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return dayKey(start) === dayKey(end)
    ? `${time(start)}–${time(end)}`
    : `${time(start)}–${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${time(end)}`;
}
