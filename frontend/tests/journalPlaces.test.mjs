import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJournalPlacesApi, placesError } from '../src/journalplaces/api.ts';
import { mapTarget, placeSummary, placeTypeLabel } from '../src/journalplaces/places.ts';
import { canHavePhotos } from '../src/poiimages/limits.ts';
import { commentablePoiId } from '../src/map/poi.ts';

const place = { id: 'saved', poiId: 'osm:n/123', name: 'Muzeul de Artă', type: 'museum', address: 'Piața Unirii 30, Cluj-Napoca',
  latitude: 46.77, longitude: 23.59, createdAt: '2026-12-31T10:00:00Z' };

test('journal places use the trip endpoints and send only the map id and address', async () => {
  const calls = [];
  const api = createJournalPlacesApi(async (path, options) => { calls.push({ path, ...options }); });
  await api.list('trip 1');
  await api.search('trip', 'artă & café');
  await api.add('trip', place);
  await api.remove('trip', 'saved');
  assert.equal(calls[0].path, '/api/journal/trips/trip%201/places');
  assert.equal(calls[1].path, '/api/journal/trips/trip/places/search?q=art%C4%83%20%26%20caf%C3%A9');
  assert.equal(calls[2].method, 'POST');
  assert.deepEqual(JSON.parse(calls[2].body), { poiId: 'osm:n/123', address: 'Piața Unirii 30, Cluj-Napoca' });
  assert.equal(calls[3].method, 'DELETE');
  assert.equal(calls[3].path, '/api/journal/trips/trip/places/saved');
});

test('place types are readable and unknown types still get a label', () => {
  assert.equal(placeTypeLabel('attraction'), 'Tourist attraction');
  assert.equal(placeTypeLabel('fast_food'), 'Fast food');
  assert.equal(placeTypeLabel(''), 'Place');
  assert.equal(placeSummary({ type: 'museum', address: null }), 'Museum');
});

test('the map receives the real place id, so photos and comments are available there', () => {
  const target = mapTarget(place);
  assert.deepEqual(target, { lat: 46.77, lng: 23.59, title: 'Muzeul de Artă',
    desc: 'Museum · Piața Unirii 30, Cluj-Napoca', poiId: 'osm:n/123' });
  assert.equal(canHavePhotos(target.poiId), true);
  assert.equal(commentablePoiId({ id: target.poiId }), 'osm:n/123');
});

test('expected failures show the server message and others a general one', () => {
  assert.equal(placesError({ status: 409, detail: 'A trip can have up to 50 places.' }), 'A trip can have up to 50 places.');
  assert.match(placesError({ status: 401, detail: 'x' }), /sign in/);
  assert.match(placesError({ status: 500, detail: 'secret' }), /unavailable/);
  assert.match(placesError(null), /unavailable/);
});
