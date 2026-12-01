import type { CalendarActivity } from './model';

export function previewActivities(today: Date): CalendarActivity[] {
  const at = (offset: number, hour: number, minute = 0) => new Date(
    today.getFullYear(), today.getMonth(), today.getDate() + offset, hour, minute,
  ).toISOString();

  return [
    { id: 'preview-restaurant', source: 'Restaurant', title: 'Dinner reservation',
      startsAt: at(0, 19), endsAt: at(0, 20, 30), location: 'Old Town',
      description: 'Example of a future journal reservation.', reminders: { inApp: true, email: false } },
    { id: 'preview-event', source: 'Saved event', title: 'Local music evening',
      startsAt: at(1, 18, 30), endsAt: at(1, 21), location: 'City centre',
      description: 'Example of an event saved to your calendar.', reminders: { inApp: false, email: false } },
    { id: 'preview-trip', source: 'Trip', title: 'Weekend getaway',
      startsAt: at(5, 9), endsAt: at(7, 17),
      description: 'Example of a multi-day activity.', reminders: { inApp: true, email: true } },
  ];
}
