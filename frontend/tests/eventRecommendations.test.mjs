import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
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
