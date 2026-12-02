export type CalendarView = 'year' | 'month' | 'day';

export interface CalendarReminderSettings {
  inApp: boolean;
  email: boolean;
}

export interface CalendarActivity {
  id: string;
  source: string;
  title: string;
  startsAt: string;
  endsAt: string;
  allDay?: boolean;
  description?: string;
  location?: string;
  reminders: CalendarReminderSettings;
}
