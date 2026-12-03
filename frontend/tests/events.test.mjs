import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatEventDate, isSafeLink } from '../src/events/format.ts';

test('event dates show the time only for timed events', () => {
  const timed = formatEventDate('2026-11-06T18:00:00Z', false);
  const allDay = formatEventDate('2026-11-06T00:00:00Z', true);
  assert.match(timed, /Nov/);
  assert.match(timed, /\d{2}:\d{2}$/);
  assert.doesNotMatch(allDay, /:/);
  assert.equal(formatEventDate('not a date', false), '');
});

test('only https links from provider data can be opened', () => {
  assert.equal(isSafeLink('https://www.bilete.ro/the-rite-of-spring/'), true);
  assert.equal(isSafeLink('http://example.com'), false);
  assert.equal(isSafeLink('javascript:alert(1)'), false);
  assert.equal(isSafeLink('https://example.com/a b'), false);
  assert.equal(isSafeLink(null), false);
});
