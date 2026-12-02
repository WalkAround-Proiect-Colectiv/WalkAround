import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMapsUrl, formatRating, splitTicketLinks } from '../src/events/details.ts';
import { distanceKm, toEventPins, toEventPinsGeoJSON } from '../src/events/mapPins.ts';

test('splitTicketLinks filters unsafe/duplicate URLs and separates tickets from info', () => {
  assert.deepEqual(splitTicketLinks(null), { buy: [], info: [] });
  const result = splitTicketLinks([
    { url: 'https://tickets.example.com/1', kind: 'TICKETS', label: 'Buy' },
    { url: 'https://tickets.example.com/1', kind: 'TICKETS', label: 'Duplicate' },
    { url: 'http://insecure.example.com', kind: 'TICKETS', label: 'HTTP' },
    { url: 'javascript:alert(1)', kind: 'INFO', label: 'XSS' },
    { url: 'https://info.example.com/event', kind: 'INFO', label: 'Details' },
  ]);
  assert.equal(result.buy.length, 1);
  assert.equal(result.buy[0].label, 'Buy');
  assert.equal(result.info.length, 1);
  assert.equal(result.info[0].label, 'Details');
});

test('formatRating formats valid ratings and review counts and rejects out-of-range values', () => {
  assert.equal(formatRating(null, 10), null);
  assert.equal(formatRating(-0.1, 10), null);
  assert.equal(formatRating(5.1, 10), null);
  assert.equal(formatRating(Number.NaN, 10), null);

  assert.equal(formatRating(4.5, null), '4.5 ★');
  assert.equal(formatRating(4.5, 0), '4.5 ★');
  assert.equal(formatRating(5, 1), '5.0 ★ (1 review)');
  assert.equal(formatRating(4.2, 42), '4.2 ★ (42 reviews)');
  assert.equal(formatRating(4.8, 2800), '4.8 ★ (2.8k reviews)');
  assert.equal(formatRating(4.0, 2000), '4.0 ★ (2k reviews)');
});

test('buildMapsUrl prefers safe mapUrl, then venue/address query, then coordinates', () => {
  assert.equal(
    buildMapsUrl({ mapUrl: 'https://maps.google.com/?q=cluj', venueName: 'Arena' }),
    'https://maps.google.com/?q=cluj',
  );
  assert.equal(
    buildMapsUrl({ mapUrl: 'http://unsafe.example', venueName: 'BT Arena', address: 'BT Arena' }),
    'https://www.google.com/maps/search/?api=1&query=BT%20Arena',
  );
  assert.equal(
    buildMapsUrl({ venueName: 'BT Arena', address: 'Aleea Stadionului 2' }),
    'https://www.google.com/maps/search/?api=1&query=BT%20Arena%2C%20Aleea%20Stadionului%202',
  );
  assert.equal(
    buildMapsUrl({ latitude: 46.77, longitude: 23.59 }),
    'https://www.google.com/maps/search/?api=1&query=46.77,23.59',
  );
  assert.equal(buildMapsUrl({}), null);
});

test('mapPins groups co-located in-coverage events, builds GeoJSON, and computes distanceKm', () => {
  const baseEvent = {
    localityKey: 'cluj',
    title: 'Concert',
    startsAt: '2026-11-06T18:00:00Z',
    allDay: false,
    eventType: 'CULTURAL',
    latitude: 46.771234,
    longitude: 23.591234,
  };
  const pins = toEventPins([
    { ...baseEvent, key: 'e1' },
    { ...baseEvent, key: 'e1' }, // duplicate key at same venue
    { ...baseEvent, key: 'e2', latitude: 46.771231, longitude: 23.591231 }, // same 5-decimal key
    { ...baseEvent, key: 'out-of-coverage', latitude: 0, longitude: 0 },
    { ...baseEvent, key: 'missing-coords', latitude: null, longitude: null },
  ]);

  assert.equal(pins.length, 1);
  assert.deepEqual(pins[0].events.map((e) => e.key), ['e1', 'e2']);

  const geo = toEventPinsGeoJSON(pins);
  assert.equal(geo.type, 'FeatureCollection');
  assert.equal(geo.features.length, 1);
  assert.deepEqual(geo.features[0].properties, { pinId: pins[0].id, count: 2 });

  assert.equal(distanceKm([23.5914, 46.7712], [23.5914, 46.7712]), 0);
  const bucharestToCluj = distanceKm([26.1025, 44.4268], [23.5914, 46.7712]);
  assert.ok(bucharestToCluj > 315 && bucharestToCluj < 335);
});
