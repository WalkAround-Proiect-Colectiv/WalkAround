import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearLocationSearches,
  fetchSearchHistory,
  parseCoordinateSearch,
  parseSearchHistory,
  recordLocationSearch,
  recordLocationView,
} from '../src/map/searchHistory.ts';

const API = 'https://api.example.test';

test('history response is parsed into searches and viewed places with map coordinates', () => {
  const history = parseSearchHistory({
    searches: [
      { id: 's1', query: 'Cluj', searchedAt: '2026-12-06T10:00:00Z' },
      { id: 's2', query: '   ', searchedAt: '2026-12-06T09:00:00Z' },
    ],
    views: [
      { id: 'v1', name: 'Piața Unirii', detail: 'Cluj-Napoca', latitude: 46.7697, longitude: 23.5897, viewedAt: '2026-12-06T10:00:00Z' },
      { id: 'v2', name: 'Bad', detail: '', latitude: 120, longitude: 23, viewedAt: '2026-12-06T10:00:00Z' },
      { id: 'v3', name: 'No detail', latitude: 46, longitude: 23, viewedAt: '2026-12-06T10:00:00Z' },
    ],
  });
  assert.deepEqual(history.searches.map(item => item.query), ['Cluj']);
  assert.deepEqual(history.views.map(item => item.id), ['v1', 'v3']);
  assert.deepEqual(history.views[0].coordinates, [23.5897, 46.7697]);
  assert.equal(history.views[1].detail, '');
});

test('malformed history responses become an empty history', () => {
  assert.deepEqual(parseSearchHistory(null), { searches: [], views: [] });
  assert.deepEqual(parseSearchHistory({ searches: 'x' }), { searches: [], views: [] });
});

test('coordinate searches are recognised as latitude, longitude pairs', () => {
  assert.deepEqual(parseCoordinateSearch('46.7712, 23.6236'), [23.6236, 46.7712]);
  assert.equal(parseCoordinateSearch('Cluj, Romania'), null);
  assert.equal(parseCoordinateSearch('46.7712'), null);
  assert.equal(parseCoordinateSearch('95, 23'), null);
});

test('history requests use the location search history endpoints', async () => {
  const requests = [];
  const fetcher = async (url, init = {}) => {
    requests.push({ url, method: init.method ?? 'GET', body: init.body });
    return url.endsWith('/api/location-search-history') && !init.method
      ? Response.json({ searches: [], views: [] })
      : new Response(null, { status: 204 });
  };

  await fetchSearchHistory(`${API}/`, fetcher);
  await recordLocationSearch(API, '  46.77, 23.59 ', fetcher);
  await recordLocationSearch(API, '   ', fetcher);
  await recordLocationView(API, { name: 'Piața Unirii', detail: 'Cluj-Napoca', coordinates: [23.5897, 46.7697] }, fetcher);
  await clearLocationSearches(API, fetcher);

  assert.deepEqual(requests.map(request => `${request.method} ${request.url}`), [
    `GET ${API}/api/location-search-history`,
    `POST ${API}/api/location-search-history/searches`,
    `POST ${API}/api/location-search-history/views`,
    `DELETE ${API}/api/location-search-history/searches`,
  ]);
  assert.deepEqual(JSON.parse(requests[1].body), { query: '46.77, 23.59' });
  assert.deepEqual(JSON.parse(requests[2].body), { name: 'Piața Unirii', detail: 'Cluj-Napoca', latitude: 46.7697, longitude: 23.5897 });
});

test('a failed history request is reported and the API base URL is required', async () => {
  await assert.rejects(fetchSearchHistory(API, async () => new Response(null, { status: 500 })));
  await assert.rejects(fetchSearchHistory('', async () => Response.json({})));
});
