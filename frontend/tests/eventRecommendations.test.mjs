import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTripEventDateRange,
  formatStrategyLabel,
  resolveDestinationCoordinates,
} from '../src/tripplan/destinationEventsHelpers.ts';

test('resolveDestinationCoordinates returns existing coordinates without lookup', async () => {
  let called = false;
  const coords = await resolveDestinationCoordinates(
    {
      name: 'Cluj-Napoca',
      country: 'Romania',
      countryCode: 'RO',
      lookupName: 'Cluj-Napoca',
      latitude: 46.7712,
      longitude: 23.5899,
    },
    async () => {
      called = true;
      return [];
    },
  );

  assert.equal(called, false);
  assert.deepEqual(coords, { latitude: 46.7712, longitude: 23.5899 });
});

test('resolveDestinationCoordinates resolves null coordinates via city lookup matching countryCode', async () => {
  const coords = await resolveDestinationCoordinates(
    {
      name: 'Cluj-Napoca',
      country: 'Romania',
      countryCode: 'ro',
      lookupName: 'Cluj-Napoca',
      latitude: null,
      longitude: null,
    },
    async () => [
      {
        name: 'Cluj-Napoca',
        country: 'Other',
        countryCode: 'US',
        lookupName: 'Cluj-Napoca',
        latitude: 10,
        longitude: 20,
      },
      {
        name: 'Cluj-Napoca',
        country: 'Romania',
        countryCode: 'RO',
        lookupName: 'Cluj-Napoca',
        latitude: 46.7712,
        longitude: 23.5899,
      },
    ],
  );

  assert.deepEqual(coords, { latitude: 46.7712, longitude: 23.5899 });
});

test('resolveDestinationCoordinates prefers exact city name match over prefix collision in same country', async () => {
  const romaCoords = await resolveDestinationCoordinates(
    {
      name: 'Roma',
      country: 'Italy',
      countryCode: 'IT',
      lookupName: 'Roma',
      latitude: null,
      longitude: null,
    },
    async () => [
      {
        name: 'Romano di Lombardia',
        country: 'Italy',
        countryCode: 'IT',
        lookupName: 'Romano di Lombardia',
        latitude: 45.521,
        longitude: 9.754,
      },
      {
        name: 'Roma',
        country: 'Italy',
        countryCode: 'IT',
        lookupName: 'Roma',
        latitude: 41.9028,
        longitude: 12.4964,
      },
    ],
  );
  assert.deepEqual(romaCoords, { latitude: 41.9028, longitude: 12.4964 });

  const brasovCoords = await resolveDestinationCoordinates(
    {
      name: 'Brasov',
      country: 'Romania',
      countryCode: 'RO',
      lookupName: 'Brasov',
      latitude: null,
      longitude: null,
    },
    async () => [
      {
        name: 'Brașovechi',
        country: 'Romania',
        countryCode: 'RO',
        lookupName: 'Brașovechi',
        latitude: 45.7,
        longitude: 25.5,
      },
      {
        name: 'Brașov',
        country: 'Romania',
        countryCode: 'RO',
        lookupName: 'Brașov',
        latitude: 45.6579,
        longitude: 25.6012,
      },
    ],
  );
  assert.deepEqual(brasovCoords, { latitude: 45.6579, longitude: 25.6012 });
});

test('resolveDestinationCoordinates returns null when lookup finds no coordinates', async () => {
  const coords = await resolveDestinationCoordinates(
    {
      name: 'Nowhere',
      country: 'Romania',
      countryCode: 'RO',
      lookupName: 'Nowhere',
      latitude: null,
      longitude: null,
    },
    async () => [],
  );

  assert.equal(coords, null);
});

test('formatStrategyLabel maps AI and RULES strategies', () => {
  assert.equal(formatStrategyLabel('AI'), 'Personalized');
  assert.equal(formatStrategyLabel('RULES'), 'Based on your preferences');
});

test('computeTripEventDateRange handles departure window, nights, checkInDate, and invalid ranges', () => {
  assert.deepEqual(
    computeTripEventDateRange('2026-12-28', '2026-12-30'),
    { from: '2026-12-28', until: '2026-12-30' },
  );
  assert.deepEqual(
    computeTripEventDateRange('2026-12-28', '2026-12-29', '2026-12-20', '5'),
    { from: '2026-12-28', until: '2027-01-03' },
  );
  assert.deepEqual(
    computeTripEventDateRange('2026-06-01', '2026-06-07', undefined, '3'),
    { from: '2026-06-01', until: '2026-06-10' },
  );
  assert.deepEqual(
    computeTripEventDateRange('2026-12-30', '2026-12-28', undefined, '3'),
    { from: '2026-12-30', until: '2027-01-02' },
  );
  assert.deepEqual(
    computeTripEventDateRange('', '', '2026-12-30', '4'),
    { from: '2026-12-30', until: '2027-01-03' },
  );
  assert.deepEqual(
    computeTripEventDateRange('2026-12-30', '2026-12-28'),
    { from: '2026-12-30', until: undefined },
  );
  assert.deepEqual(computeTripEventDateRange('', ''), {});
});
