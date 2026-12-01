import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTRACTIONS_FILTER,
  filterEvents,
  filterPoiStyle,
  isPoiLayer,
} from '../src/map/filters.ts';

test('isPoiLayer identifies app POI layers and vector poi source-layers', () => {
  assert.equal(isPoiLayer({ id: 'poi-dot', type: 'circle', source: 'pois' }), true);
  assert.equal(isPoiLayer({ id: 'custom-poi', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi' }), true);
  assert.equal(isPoiLayer({ id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' }), false);
});

test('filterEvents handles poiFilter and eventType filters', () => {
  const events = [
    { key: 'e1', eventType: 'CULTURAL' },
    { key: 'e2', eventType: 'SPORTS' },
    { key: 'e3' },
  ];
  assert.deepEqual(filterEvents(events, 'attractions', 'all'), []);
  assert.deepEqual(filterEvents(events, 'all', 'all').map((e) => e.key), ['e1', 'e2', 'e3']);
  assert.deepEqual(filterEvents(events, 'events', 'CULTURAL').map((e) => e.key), ['e1']);
  assert.deepEqual(filterEvents(events, 'events', 'OTHER').map((e) => e.key), ['e3']);
});

test('filterPoiStyle updates POI visibility and attraction filters without mutating source style', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'background', type: 'background', layout: { visibility: 'visible' } },
      { id: 'poi-cluster', type: 'circle', source: 'pois', layout: { visibility: 'visible' } },
      { id: 'poi-dot', type: 'circle', source: 'pois', filter: ['==', ['get', 'active'], true] },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };
  const snapshot = JSON.stringify(baseStyle);

  const eventsOnly = filterPoiStyle(baseStyle, 'events');
  assert.equal(eventsOnly.layers[0].layout?.visibility, 'visible');
  assert.equal(eventsOnly.layers[1].layout?.visibility, 'none');
  assert.equal(eventsOnly.layers[2].layout?.visibility, 'none');
  assert.equal(eventsOnly.layers[3].layout?.visibility, 'none');

  const attractionsOnly = filterPoiStyle(baseStyle, 'attractions');
  assert.equal(attractionsOnly.layers[1].layout?.visibility, 'none');
  assert.equal(attractionsOnly.layers[2].layout?.visibility, 'visible');
  assert.deepEqual(attractionsOnly.layers[2].filter, ['all', ['==', ['get', 'active'], true], ATTRACTIONS_FILTER]);
  assert.equal(attractionsOnly.layers[3].layout?.visibility, 'visible');
  assert.ok(Array.isArray(attractionsOnly.layers[3].filter));
  assert.equal(attractionsOnly.layers[3].filter[0], 'any');

  const allPois = filterPoiStyle(baseStyle, 'all');
  assert.equal(allPois.layers[1].layout?.visibility, 'visible');

  assert.equal(JSON.stringify(baseStyle), snapshot);
});
