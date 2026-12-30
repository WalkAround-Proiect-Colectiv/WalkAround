import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLACES,
  MIN_ZOOM,
  MAX_ZOOM,
  MIN_POI_HIT_RADIUS_PIXELS,
  MAX_POI_HIT_RADIUS_PIXELS,
  POI_HIT_RADIUS_METERS,
  isInCoverage,
  MAP_STYLE_URL,
  getPoiHitRadiusPixels,
} from '../src/map/config.ts';
import { buildMapStyle, resolveStyleResources, SATELLITE_SOURCE_ID, TERRAIN_SOURCE_ID } from '../src/map/style.ts';
import { commentablePoiId, readPoi, selectMapHit, selectMapPois } from '../src/map/poi.ts';

test('comments require a stable canonical or namespaced OSM POI identity', () => {
  for (const id of ['01234567-89ab-cdef-0123-456789abcdef', 'osm:n/123', 'osm:w/123', 'osm:r/123']) {
    assert.equal(commentablePoiId({ id }), id);
  }
  for (const id of ['selected-coordinate', undefined, 'Cafe', 'osm:n/-1', 'osm:n/0', 'osm:n/123?other=1']) {
    assert.equal(commentablePoiId({ id }), null);
  }
  assert.equal(commentablePoiId(null), null);
});

test('Romania camera presets use longitude/latitude inside supported bounds', () => {
  for (const place of PLACES) {
    assert.ok(isInCoverage(...place.center), place.name);
    assert.ok(place.zoom >= MIN_ZOOM && place.zoom <= MAX_ZOOM);
  }
});

test('coverage rejects out-of-region or invalid coordinates', () => {
  assert.equal(isInCoverage(0, 0), false);
  assert.equal(isInCoverage(NaN, 45), false);
  assert.equal(isInCoverage(45, 26), false);
  assert.ok(MAP_STYLE_URL.startsWith('https://') || MAP_STYLE_URL.startsWith('http://'));
});

test('POI hit radius scales with zoom and stays bounded', () => {
  const zoomSix = getPoiHitRadiusPixels(6, 45.9);
  const zoomFourteen = getPoiHitRadiusPixels(14, 45.9);
  const zoomTwenty = getPoiHitRadiusPixels(20, 45.9);

  assert.equal(POI_HIT_RADIUS_METERS, 15);
  assert.equal(MIN_POI_HIT_RADIUS_PIXELS, 8);
  assert.equal(MAX_POI_HIT_RADIUS_PIXELS, 24);
  assert.equal(zoomSix, MIN_POI_HIT_RADIUS_PIXELS);
  assert.ok(zoomFourteen >= zoomSix);
  assert.ok(zoomTwenty <= MAX_POI_HIT_RADIUS_PIXELS);
  assert.equal(getPoiHitRadiusPixels(NaN, NaN), getPoiHitRadiusPixels(PLACES[0].zoom, PLACES[0].center[1]));
});

test('basemaps recolour or replace the base style without mutating the source', () => {
  const original = {
    version: 8,
    sources: { base: { type: 'vector', tiles: ['https://example.test/{z}/{x}/{y}.pbf'] }, shade: { type: 'raster', tiles: [] } },
    layers: [
      { id: 'background', type: 'background' },
      { id: 'natural_earth', type: 'raster', source: 'shade' },
      { id: 'water', type: 'fill', source: 'base', 'source-layer': 'water' },
      { id: 'building-3d', type: 'fill-extrusion', source: 'base', 'source-layer': 'building' },
      { id: 'road_minor', type: 'line', source: 'base', 'source-layer': 'transportation' },
      { id: 'label_city', type: 'symbol', source: 'base', 'source-layer': 'place', layout: {} },
    ],
  };
  const ids = style => style.layers.map(layer => layer.id);

  const warm = buildMapStyle(original, 'walkaround');
  assert.deepEqual(ids(warm), ['background', 'water', 'building-3d', 'road_minor', 'label_city']);
  assert.equal(warm.layers[1].paint['fill-color'], '#A9D8EE');
  assert.equal(warm.sources.shade, undefined);
  assert.equal(warm.sources[TERRAIN_SOURCE_ID].type, 'raster-dem');

  const roads = buildMapStyle(original, 'roads');
  assert.ok(ids(roads).includes('building-3d'));
  assert.equal(roads.layers[1].paint, undefined);

  const satellite = buildMapStyle(original, 'satellite', 'https://tiles.test/{z}/{x}/{y}.jpg');
  assert.deepEqual(ids(satellite), ['background', 'satellite', 'label_city']);
  assert.equal(satellite.sources[SATELLITE_SOURCE_ID].tiles[0], 'https://tiles.test/{z}/{x}/{y}.jpg');

  const terrain = buildMapStyle(original, 'terrain');
  assert.ok(ids(terrain).includes('terrain-hillshade'));
  assert.equal(terrain.terrain, undefined);

  assert.equal(original.layers.length, 6);
  assert.equal(original.layers[1].type, 'raster');
});

test('relative style resources resolve against the tile gateway rather than the app origin', () => {
  const original = { version: 8, glyphs: '/font/{fontstack}/{range}', sprite: './sprites/base',
    sources: { base: { type: 'vector', tiles: ['/tiles/basemap/{z}/{x}/{y}'] }, metadata: { type: 'vector', url: '/tiles/basemap' } }, layers: [] };
  const result = resolveStyleResources(original, 'http://192.168.1.50:3001/style.json');
  assert.equal(result.sources.base.tiles[0], 'http://192.168.1.50:3001/tiles/basemap/{z}/{x}/{y}');
  assert.equal(result.sources.metadata.url, 'http://192.168.1.50:3001/tiles/basemap');
  assert.equal(result.glyphs, 'http://192.168.1.50:3001/font/{fontstack}/{range}');
  assert.equal(result.sprite, 'http://192.168.1.50:3001/sprites/base');
  assert.equal(original.sources.base.tiles[0], '/tiles/basemap/{z}/{x}/{y}');
});

test('absolute hosted resources and sprite arrays remain supported', () => {
  const result = resolveStyleResources({ version: 8, sources: { base: { type: 'vector', url: 'https://tiles.example.test/source' } },
    sprite: [{ id: 'base', url: '/sprites/base' }], layers: [] }, 'https://maps.example.test/style.json');
  assert.equal(result.sources.base.url, 'https://tiles.example.test/source');
  assert.equal(result.sprite[0].url, 'https://maps.example.test/sprites/base');
});

test('POI selection accepts public display fields and ignores provider payloads', () => {
  const poi = readPoi({ poi_id: 'canonical-id', name: ' Place ', category: 'food_drink', sources: 'OSM',
    attribution: 'Contributors', licenses: 'ODbL-1.0', raw_payload: { secret: 'must-not-copy' } });
  assert.deepEqual(poi, { id: 'canonical-id', name: 'Place', category: 'food drink', sources: 'OSM', attribution: 'Contributors', licenses: 'ODbL-1.0' });
  assert.equal(readPoi(null), null);
  assert.equal(readPoi({ name: 'Map label', category: 'tourism' }), null);
  assert.equal(readPoi({ poi_id: 'id', name: 42, category: 'other' }), null);
});

test('a POI inside a danger zone takes selection priority', () => {
  const hit = selectMapHit([{ properties: { poi_id: 'id', name: 'Cafe', category: 'food_drink' } }],
    [{ properties: { h3Index: 'zone', intensity: 3, topCategories: ['Theft'] } }]);
  assert.equal(hit.poi?.name, 'Cafe');
  assert.equal(hit.zone, null);
});

test('clustered POI hits preserve every distinct candidate and exact coordinates', () => {
  const features = [
    { properties: { poi_id: 'cafe', name: 'Cafe', category: 'food_drink' }, geometry: { type: 'Point', coordinates: [23.01, 46.01] } },
    { properties: { poi_id: 'museum', name: 'Museum', category: 'tourism' }, geometry: { type: 'Point', coordinates: [23.0101, 46.0101] } },
    { properties: { poi_id: 'cafe', name: 'Cafe', category: 'food_drink' }, geometry: { type: 'Point', coordinates: [23.01, 46.01] } },
  ];
  const candidates = selectMapPois(features);
  assert.equal(candidates.length, 2);
  assert.deepEqual(candidates[0].coordinates, [23.01, 46.01]);
  assert.deepEqual(candidates[1].coordinates, [23.0101, 46.0101]);
  assert.equal(selectMapHit(features, []).poi?.id, 'cafe');
});

test('zone-only selection handles web JSON categories and native arrays', () => {
  for (const topCategories of [['Theft'], '["Theft"]']) {
    const hit = selectMapHit([], [{ properties: { h3Index: 'zone', intensity: 3, topCategories } }]);
    assert.equal(hit.poi, null);
    assert.deepEqual(hit.zone, { h3Index: 'zone', intensity: 3, categories: ['Theft'] });
  }
});

test('empty map and malformed categories do not leave a stale or invalid selection', () => {
  assert.deepEqual(selectMapHit([], []), { poi: null, zone: null });
  assert.deepEqual(selectMapHit([], [{ properties: null }]), { poi: null, zone: null });
  assert.deepEqual(selectMapHit([], [{ properties: { h3Index: 'zone', intensity: 2, topCategories: 'bad JSON' } }]).zone?.categories, []);
});