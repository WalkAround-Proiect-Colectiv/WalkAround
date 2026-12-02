import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openNotificationTarget } from '../src/notifications/navigation.ts';
import { publishInboxChanged, subscribeToInboxChanges } from '../src/notifications/liveInbox.ts';

test('openNotificationTarget routes valid internal targets and ignores invalid/unknown ones', () => {
  const pushed = [];
  const router = { push(target) { pushed.push(target); } };

  const groupId = '01234567-89ab-cdef-0123-456789abcdef';
  const planId = 'fedcba98-7654-3210-fedc-ba9876543210';
  const activityId = '11111111-2222-3333-4444-555555555555';

  assert.equal(openNotificationTarget({ key: 'trip_group', params: { groupId } }, router), true);
  assert.deepEqual(pushed.at(-1), { pathname: '/trip-groups', params: { groupId } });

  assert.equal(openNotificationTarget({ key: 'group_plan', params: { groupId, planId } }, router), true);
  assert.deepEqual(pushed.at(-1), { pathname: '/trip-groups', params: { groupId, planId, tab: 'plan' } });

  assert.equal(
    openNotificationTarget({ key: 'event', params: { eventKey: 'ev_1:cluj', localityKey: 'cluj' } }, router),
    true,
  );
  assert.deepEqual(pushed.at(-1), {
    pathname: '/events/details',
    params: { eventKey: 'ev_1:cluj', localityKey: 'cluj' },
  });

  assert.equal(
    openNotificationTarget(
      { key: 'calendar_activity', params: { activityId, startsAt: '2026-11-06T10:00:00Z' } },
      router,
    ),
    true,
  );
  assert.deepEqual(pushed.at(-1), {
    pathname: '/calendar',
    params: { activityId, startsAt: '2026-11-06T10:00:00Z' },
  });

  const validCount = pushed.length;
  assert.equal(openNotificationTarget(null, router), false);
  assert.equal(openNotificationTarget({ key: 'trip_group', params: { groupId: 'not-a-uuid' } }, router), false);
  assert.equal(openNotificationTarget({ key: 'event', params: { eventKey: '../bad', localityKey: 'cluj' } }, router), false);
  assert.equal(openNotificationTarget({ key: 'event', params: { eventKey: 'ok', localityKey: '' } }, router), false);
  assert.equal(openNotificationTarget({ key: 'calendar_activity', params: { activityId, startsAt: 'not-a-date' } }, router), false);
  assert.equal(openNotificationTarget({ key: 'unknown_key', params: { groupId } }, router), false);
  assert.equal(pushed.length, validCount);
});

test('liveInbox notifies active subscribers and respects unsubscribe', () => {
  let count = 0;
  let unsubscribedCount = 0;
  const unsub1 = subscribeToInboxChanges(() => { count += 1; });
  const unsub2 = subscribeToInboxChanges(() => { unsubscribedCount += 1; });
  unsub2();

  publishInboxChanged();
  publishInboxChanged();
  unsub1();
  publishInboxChanged();

  assert.equal(count, 2);
  assert.equal(unsubscribedCount, 0);
});
