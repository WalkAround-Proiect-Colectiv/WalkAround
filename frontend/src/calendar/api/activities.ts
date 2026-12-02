import { authenticatedRequest } from '../../login/api/session';
import { ApiError } from '../../login/api/http';
import type { CalendarActivity, CalendarReminderSettings } from '../model';

export interface CreateCalendarActivity {
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  reminders: CalendarReminderSettings;
}

async function calendarRequest<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    return await authenticatedRequest<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.detail) throw new Error(error.detail);
    throw error;
  }
}

export function listCalendarActivities(from: Date, until: Date): Promise<CalendarActivity[]> {
  const query = new URLSearchParams({ from: from.toISOString(), until: until.toISOString() });
  return calendarRequest<CalendarActivity[]>(`/api/calendar/activities?${query}`);
}

export function createCalendarActivity(activity: CreateCalendarActivity): Promise<CalendarActivity> {
  return calendarRequest<CalendarActivity>('/api/calendar/activities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(activity),
  });
}

export function updateCalendarReminders(id: string, reminders: CalendarReminderSettings): Promise<CalendarActivity> {
  return calendarRequest<CalendarActivity>(`/api/calendar/activities/${encodeURIComponent(id)}/reminders`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reminders),
  });
}
