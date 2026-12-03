import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTRACTIONS_FILTER,
  HOTELS_FILTER,
  RESTAURANTS_FILTER,
  CAFES_FILTER,
  MARKETS_FILTER,
  BARS_FILTER,
  PHARMACIES_FILTER,
  ATMS_FILTER,
  HOSPITALS_FILTER,
  EDUCATION_FILTER,
  MUSEUMS_FILTER,
  WORSHIP_FILTER,
  CLINICS_FILTER,
  POI_OPTIONS,
  COLLAPSED_POI_OPTIONS,
  visiblePoiOptions,
  filterEvents,
  selectedPoiFilters,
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

test('filterEvents hides events for hotel and restaurant filters', () => {
  const events = [{ key: 'e1', eventType: 'CULTURAL' }];
  assert.deepEqual(filterEvents(events, 'hotels', 'all'), []);
  assert.deepEqual(filterEvents(events, 'restaurants', 'all'), []);
});

test('filterPoiStyle keeps only hotels or restaurants on self-hosted and hosted POI layers', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'poi-cluster', type: 'circle', source: 'basemap' },
      { id: 'poi-dot', type: 'circle', source: 'pois' },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };
  const snapshot = JSON.stringify(baseStyle);

  const hotels = filterPoiStyle(baseStyle, 'hotels');
  assert.equal(hotels.layers[0].layout?.visibility, 'none');
  assert.equal(hotels.layers[1].layout?.visibility, 'visible');
  assert.deepEqual(hotels.layers[1].filter, HOTELS_FILTER);
  assert.deepEqual(hotels.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['hotel', 'motel', 'hostel', 'guest_house']]]);

  const restaurants = filterPoiStyle(baseStyle, 'restaurants');
  assert.equal(restaurants.layers[0].layout?.visibility, 'none');
  assert.deepEqual(restaurants.layers[1].filter, RESTAURANTS_FILTER);
  assert.deepEqual(restaurants.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['restaurant']]]);

  const cafes = filterPoiStyle(baseStyle, 'cafes');
  assert.equal(cafes.layers[0].layout?.visibility, 'none');
  assert.deepEqual(cafes.layers[1].filter, CAFES_FILTER);
  assert.deepEqual(cafes.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['cafe']]]);
  assert.deepEqual(filterEvents([{ key: 'e1' }], 'cafes', 'all'), []);

  const markets = filterPoiStyle(baseStyle, 'markets');
  assert.equal(markets.layers[0].layout?.visibility, 'none');
  assert.deepEqual(markets.layers[1].filter, MARKETS_FILTER);
  assert.deepEqual(markets.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['supermarket', 'convenience', 'marketplace']]]);

  const bars = filterPoiStyle(baseStyle, 'bars');
  assert.equal(bars.layers[0].layout?.visibility, 'none');
  assert.deepEqual(bars.layers[1].filter, BARS_FILTER);
  assert.deepEqual(bars.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['bar', 'pub']]]);
  assert.deepEqual(filterEvents([{ key: 'e1' }], 'bars', 'all'), []);

  assert.equal(JSON.stringify(baseStyle), snapshot);
});

test('selectedPoiFilters treats all and an empty list as no filter', () => {
  assert.deepEqual(selectedPoiFilters('all'), []);
  assert.deepEqual(selectedPoiFilters([]), []);
  assert.deepEqual(selectedPoiFilters('hotels'), ['hotels']);
  assert.deepEqual(selectedPoiFilters(['all', 'bars', 'cafes']), ['bars', 'cafes']);
});

test('filterEvents keeps events only when nothing or events is selected', () => {
  const events = [{ key: 'e1', eventType: 'SPORTS' }, { key: 'e2', eventType: 'CULTURAL' }];
  assert.deepEqual(filterEvents(events, [], 'all').map((e) => e.key), ['e1', 'e2']);
  assert.deepEqual(filterEvents(events, ['hotels', 'bars'], 'all'), []);
  assert.deepEqual(filterEvents(events, ['events', 'hotels'], 'SPORTS').map((e) => e.key), ['e1']);
});

test('filterPoiStyle combines several selected place filters with any', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'poi-cluster', type: 'circle', source: 'basemap' },
      { id: 'poi-dot', type: 'circle', source: 'pois', filter: ['==', ['get', 'active'], true] },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };
  const snapshot = JSON.stringify(baseStyle);

  const hotelsAndBars = filterPoiStyle(baseStyle, ['hotels', 'bars']);
  assert.equal(hotelsAndBars.layers[0].layout?.visibility, 'none');
  assert.equal(hotelsAndBars.layers[1].layout?.visibility, 'visible');
  assert.deepEqual(hotelsAndBars.layers[1].filter,
    ['all', ['==', ['get', 'active'], true], ['any', HOTELS_FILTER, BARS_FILTER]]);
  assert.deepEqual(hotelsAndBars.layers[2].filter, ['any',
    ['in', ['get', 'subclass'], ['literal', ['hotel', 'motel', 'hostel', 'guest_house']]],
    ['in', ['get', 'subclass'], ['literal', ['bar', 'pub']]]]);

  // Events plus places shows the selected places; events alone hides every POI layer.
  const eventsAndCafes = filterPoiStyle(baseStyle, ['events', 'cafes']);
  assert.equal(eventsAndCafes.layers[1].layout?.visibility, 'visible');
  assert.deepEqual(eventsAndCafes.layers[1].filter, ['all', ['==', ['get', 'active'], true], CAFES_FILTER]);
  assert.equal(filterPoiStyle(baseStyle, ['events']).layers[1].layout?.visibility, 'none');

  const none = filterPoiStyle(baseStyle, []);
  assert.equal(none.layers[0].layout?.visibility, 'visible');
  assert.deepEqual(none.layers[1].filter, ['==', ['get', 'active'], true]);

  assert.equal(JSON.stringify(baseStyle), snapshot);
});

test('filterPoiStyle keeps only pharmacies or ATMs', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'poi-cluster', type: 'circle', source: 'basemap' },
      { id: 'poi-dot', type: 'circle', source: 'pois' },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };

  const pharmacies = filterPoiStyle(baseStyle, ['pharmacies']);
  assert.equal(pharmacies.layers[0].layout?.visibility, 'none');
  assert.deepEqual(pharmacies.layers[1].filter, PHARMACIES_FILTER);
  assert.deepEqual(pharmacies.layers[2].filter, ['in', ['get', 'subclass'], ['literal', ['pharmacy']]]);

  const both = filterPoiStyle(baseStyle, ['pharmacies', 'atms']);
  assert.deepEqual(both.layers[1].filter, ['any', PHARMACIES_FILTER, ATMS_FILTER]);
  assert.deepEqual(both.layers[2].filter, ['any',
    ['in', ['get', 'subclass'], ['literal', ['pharmacy']]],
    ['in', ['get', 'subclass'], ['literal', ['atm']]]]);
  assert.deepEqual(filterEvents([{ key: 'e1' }], ['atms'], 'all'), []);
});

test('filterPoiStyle keeps only hospitals, education or museums', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'poi-cluster', type: 'circle', source: 'basemap' },
      { id: 'poi-dot', type: 'circle', source: 'pois' },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };

  const education = filterPoiStyle(baseStyle, ['education']);
  assert.equal(education.layers[0].layout?.visibility, 'none');
  assert.deepEqual(education.layers[1].filter, EDUCATION_FILTER);
  assert.deepEqual(education.layers[2].filter,
    ['in', ['get', 'subclass'], ['literal', ['school', 'university', 'college', 'kindergarten']]]);

  const all = filterPoiStyle(baseStyle, ['hospitals', 'education', 'museums']);
  assert.deepEqual(all.layers[1].filter, ['any', HOSPITALS_FILTER, EDUCATION_FILTER, MUSEUMS_FILTER]);
  assert.deepEqual(all.layers[2].filter, ['any',
    ['in', ['get', 'subclass'], ['literal', ['hospital']]],
    ['in', ['get', 'subclass'], ['literal', ['school', 'university', 'college', 'kindergarten']]],
    ['in', ['get', 'subclass'], ['literal', ['museum']]]]);
  assert.deepEqual(filterEvents([{ key: 'e1' }], ['museums'], 'all'), []);
});

test('filterPoiStyle maps the newer place filters to their OSM types', () => {
  const baseStyle = {
    version: 8,
    sources: {},
    layers: [
      { id: 'poi-dot', type: 'circle', source: 'pois' },
      { id: 'hosted-poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
    ],
  };
  const hosted = (types) => ['in', ['get', 'subclass'], ['literal', types]];
  const expected = {
    worship: ['place_of_worship'],
    banks: ['bank'],
    fastFood: ['fast_food'],
    bakeries: ['bakery', 'pastry', 'confectionery'],
    gasStations: ['fuel'],
    clinics: ['clinic', 'doctors', 'dentist'],
    postOffices: ['post_office', 'parcel_locker'],
    touristInfo: ['information', 'viewpoint'],
  };
  for (const [filter, types] of Object.entries(expected)) {
    const style = filterPoiStyle(baseStyle, [filter]);
    assert.deepEqual(style.layers[0].filter, ['in', ['get', 'subtype'], ['literal', types]], filter);
    assert.deepEqual(style.layers[1].filter, hosted(types), filter);
  }
  assert.deepEqual(filterPoiStyle(baseStyle, ['worship', 'clinics']).layers[0].filter, ['any', WORSHIP_FILTER, CLINICS_FILTER]);
});

test('every place filter has exactly one panel option', () => {
  const values = POI_OPTIONS.map(([value]) => value);
  assert.equal(new Set(values).size, values.length);
  for (const value of values) {
    if (value === 'events') continue;
    assert.notEqual(filterPoiStyle({ version: 8, sources: {}, layers: [{ id: 'poi-dot', type: 'circle', source: 'pois' }] }, [value]).layers[0].filter,
      undefined, `${value} has no layer filter`);
  }
});

test('visiblePoiOptions shows the first options, plus selected ones, until expanded', () => {
  const collapsed = visiblePoiOptions([], false).map(([value]) => value);
  assert.equal(collapsed.length, COLLAPSED_POI_OPTIONS);
  assert.deepEqual(collapsed, POI_OPTIONS.slice(0, COLLAPSED_POI_OPTIONS).map(([value]) => value));

  const withSelection = visiblePoiOptions(['gasStations'], false).map(([value]) => value);
  assert.equal(withSelection.length, COLLAPSED_POI_OPTIONS + 1);
  assert.equal(withSelection.at(-1), 'gasStations');

  assert.equal(visiblePoiOptions([], true).length, POI_OPTIONS.length);
});
