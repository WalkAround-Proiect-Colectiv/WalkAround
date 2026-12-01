import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activityTime,
  addDays,
  dayKey,
  indexActivities,
  monthDays,
  startOfDay,
} from '../src/calendar/dates.ts';
import { layoutTimedActivities, MIN_CARD_HEIGHT } from '../src/calendar/dayTimelineLayout.ts';
import { publishCalendarChanged, subscribeToCalendarChanges } from '../src/calendar/liveCalendar.ts';

test('calendar date helpers format keys, pad Monday-first months, and index half-open intervals', () => {
  const nov5 = new Date(2026, 10, 5, 14, 30);
  assert.equal(dayKey(nov5), '2026-11-05');
  assert.equal(startOfDay(nov5).getHours(), 0);
  assert.equal(dayKey(addDays(nov5, 3)), '2026-11-08');

  // Nov 1, 2026 is Sunday -> 6 leading nulls + 30 days
  const grid = monthDays(2026, 10);
  assert.equal(grid.length, 36);
  assert.deepEqual(grid.slice(0, 6), [null, null, null, null, null, null]);
  assert.equal(grid[6]?.getDate(), 1);
  assert.equal(grid[35]?.getDate(), 30);

  const activities = [
    {
      id: 'a-midnight',
      source: 'CUSTOM',
      title: 'Evening walk',
      startsAt: new Date(2026, 10, 5, 22, 0).toISOString(),
      endsAt: new Date(2026, 10, 6, 0, 0).toISOString(),
      reminders: { inApp: true, email: false },
    },
    {
      id: 'a-earlier',
      source: 'CUSTOM',
      title: 'Morning coffee',
      startsAt: new Date(2026, 10, 5, 9, 0).toISOString(),
      endsAt: new Date(2026, 10, 5, 10, 0).toISOString(),
      reminders: { inApp: false, email: false },
    },
    {
      id: 'a-multiday',
      source: 'CUSTOM',
      title: 'Weekend trip',
      startsAt: new Date(2026, 10, 6, 10, 0).toISOString(),
      endsAt: new Date(2026, 10, 7, 18, 0).toISOString(),
      allDay: true,
      reminders: { inApp: false, email: false },
    },
    {
      id: 'a-invalid',
      source: 'CUSTOM',
      title: 'Invalid',
      startsAt: new Date(2026, 10, 5, 12, 0).toISOString(),
      endsAt: new Date(2026, 10, 5, 11, 0).toISOString(),
      reminders: { inApp: false, email: false },
    },
  ];

  const indexed = indexActivities(activities, new Date(2026, 10, 5), new Date(2026, 10, 7));
  // Nov 5 has earlier then midnight checkout; Nov 6 does NOT include midnight checkout
  assert.deepEqual(indexed.get('2026-11-05')?.map((a) => a.id), ['a-earlier', 'a-midnight']);
  assert.deepEqual(indexed.get('2026-11-06')?.map((a) => a.id), ['a-multiday']);
  assert.deepEqual(indexed.get('2026-11-07')?.map((a) => a.id), ['a-multiday']);

  assert.equal(activityTime(activities[2]), 'All day');
  assert.match(activityTime(activities[1]), /–/);
  assert.match(
    activityTime({
      ...activities[1],
      endsAt: new Date(2026, 10, 6, 10, 0).toISOString(),
    }),
    /(?:Nov 6|6 Nov)/,
  );
});

test('dayTimelineLayout skips all-day events, enforces min height, and assigns lanes for overlaps', () => {
  const day = new Date(2026, 10, 5);
  const layout = layoutTimedActivities(day, [
    {
      id: 'all-day',
      source: 'CUSTOM',
      title: 'All day',
      startsAt: new Date(2026, 10, 5, 0, 0).toISOString(),
      endsAt: new Date(2026, 10, 6, 0, 0).toISOString(),
      allDay: true,
      reminders: { inApp: false, email: false },
    },
    {
      id: 'short-1',
      source: 'CUSTOM',
      title: 'Quick sync',
      startsAt: new Date(2026, 10, 5, 10, 0).toISOString(),
      endsAt: new Date(2026, 10, 5, 10, 5).toISOString(),
      reminders: { inApp: false, email: false },
    },
    {
      id: 'overlap-2',
      source: 'CUSTOM',
      title: 'Overlapping call',
      startsAt: new Date(2026, 10, 5, 10, 10).toISOString(),
      endsAt: new Date(2026, 10, 5, 11, 0).toISOString(),
      reminders: { inApp: false, email: false },
    },
    {
      id: 'later-3',
      source: 'CUSTOM',
      title: 'Afternoon walk',
      startsAt: new Date(2026, 10, 5, 14, 0).toISOString(),
      endsAt: new Date(2026, 10, 5, 15, 0).toISOString(),
      reminders: { inApp: false, email: false },
    },
  ]);

  assert.equal(layout.blocks.length, 3);
  assert.equal(layout.maxColumns, 2);

  const [first, second, third] = layout.blocks;
  assert.equal(first.activity.id, 'short-1');
  assert.equal(first.height, MIN_CARD_HEIGHT);
  assert.equal(first.lane, 0);
  assert.equal(first.columns, 2);

  assert.equal(second.activity.id, 'overlap-2');
  assert.equal(second.lane, 1);
  assert.equal(second.columns, 2);

  assert.equal(third.activity.id, 'later-3');
  assert.equal(third.lane, 0);
  assert.equal(third.columns, 1);
});

test('liveCalendar debounces rapid change publications and supports unsubscribe', async () => {
  let calls = 0;
  let removedCalls = 0;
  const unsubActive = subscribeToCalendarChanges(() => { calls += 1; });
  const unsubRemoved = subscribeToCalendarChanges(() => { removedCalls += 1; });
  unsubRemoved();

  publishCalendarChanged();
  publishCalendarChanged();
  publishCalendarChanged();

  await new Promise((resolve) => setTimeout(resolve, 220));
  unsubActive();

  assert.equal(calls, 1);
  assert.equal(removedCalls, 0);
});
