import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { latLngToCell } from 'h3-js';
import {
  clockTime, decodeGeometry, journeyFeatures, journeySummary, legText, minutes, operators, searchKey,
  TRANSIT_MODES, walksThroughDanger,
} from '../src/transit/journeys.ts';

/** Encodes [lat, lng] pairs as a polyline. */
function encode(points, precision = 6) {
  let out = '';
  let previous = [0, 0];
  for (const point of points) {
    const scaled = point.map(value => Math.round(value * 10 ** precision));
    scaled.forEach((value, axis) => {
      const delta = value - previous[axis];
      let rest = delta < 0 ? ~(delta << 1) : delta << 1;
      while (rest >= 0x20) { out += String.fromCharCode((0x20 | (rest & 0x1f)) + 63); rest >>= 5; }
      out += String.fromCharCode(rest + 63);
    });
    previous = scaled;
  }
  return out;
}

const walk = (points, extra = {}) => ({
  mode: null, line: null, headsign: null, color: null, fromName: null, toName: 'Stop A',
  departure: '2026-12-02T08:00:00Z', arrival: '2026-12-02T08:04:00Z', durationSeconds: 240, distanceMeters: 300,
  stopCount: 0, operatorName: null, operatorUrl: null, geometry: encode(points), geometryPrecision: 6, realTime: false, ...extra,
});
const ride = (points, extra = {}) => ({
  ...walk(points), mode: 'TRAM', line: '101', headsign: 'Gară', color: '#123456', fromName: 'Stop A', toName: 'Stop B',
  departure: '2026-12-02T08:05:00Z', arrival: '2026-12-02T08:20:00Z', stopCount: 4, operatorName: 'Operator',
  operatorUrl: 'https://example.org/', ...extra,
});
const A = [46.757, 23.557];
const B = [46.760, 23.557];
const C = [46.784, 23.586];
const journey = (...legs) => ({ departure: legs[0].departure, arrival: legs.at(-1).arrival, durationSeconds: 1200, transfers: 0, legs });

test('geometry is decoded to GeoJSON order for both precisions', () => {
  for (const precision of [5, 6]) {
    assert.deepEqual(decodeGeometry(encode([A, C], precision), precision), [[23.557, 46.757], [23.586, 46.784]]);
  }
  assert.deepEqual(decodeGeometry('', 6), []);
});

test('each leg becomes its own line: walking grey, rides in the line or vehicle color', () => {
  const data = journeyFeatures(journey(walk([A, B]), ride([B, C]), ride([B, C], { color: null }), walk([])));
  assert.deepEqual(data.features.map(feature => feature.properties.color), ['#758091', '#123456', '#d97706']);
});

test('a danger zone between two far points of a walking part is noticed', () => {
  const middle = latLngToCell((A[0] + B[0]) / 2, A[1], 11);
  assert.equal(walksThroughDanger(journey(walk([A, B]), ride([B, C])), [middle]), true);
});

test('danger zones crossed only by a vehicle, or none, give no warning', () => {
  const onRide = latLngToCell((B[0] + C[0]) / 2, (B[1] + C[1]) / 2, 11);
  assert.equal(walksThroughDanger(journey(walk([A, B]), ride([B, C])), [onRide]), false);
  assert.equal(walksThroughDanger(journey(walk([A, B])), []), false);
});

test('times are shown in Romanian time in winter and summer', () => {
  assert.equal(clockTime('2026-12-02T08:05:00Z'), '10:05');
  assert.equal(clockTime('2026-07-02T08:05:00Z'), '11:05');
});

test('durations and steps read naturally', () => {
  assert.equal(minutes(10), '1 min');
  assert.equal(minutes(3900), '1 h 5 min');
  assert.equal(legText(walk([A, B])), 'Walk 4 min to Stop A');
  assert.equal(legText(walk([A, B], { toName: null })), 'Walk 4 min to your destination');
  assert.equal(legText(ride([B, C])), 'Tram 101 towards Gară: 10:05 Stop A → 10:20 Stop B (4 stops)');
  assert.match(legText(ride([B, C], { stopCount: 1 })), /\(1 stop\)$/);
  assert.equal(journeySummary(journey(walk([A, B]), ride([B, C]), ride([B, C], { mode: 'BUS', line: null }))), 'Tram 101 → Bus');
});

test('operators are listed once', () => {
  assert.deepEqual(operators(journey(ride([A, B]), walk([A, B]), ride([B, C]))), [{ name: 'Operator', url: 'https://example.org/' }]);
});

test('the search key ignores names and vehicle order, and is missing until a search is possible', () => {
  const start = { lat: 1, lng: 2, name: 'x' };
  const end = { lat: 3, lng: 4 };
  assert.equal(searchKey(start, end, ['BUS', 'TRAM']), searchKey({ lat: 1, lng: 2 }, end, ['TRAM', 'BUS']));
  assert.notEqual(searchKey(start, end, ['BUS']), searchKey(start, end, ['TRAM']));
  for (const args of [[null, end, ['BUS']], [start, null, ['BUS']], [start, end, []]]) assert.equal(searchKey(...args), null);
});

test('the app offers the vehicles the backend accepts', () => {
  const source = readFileSync(new URL('../../services/routing-service/src/main/java/services/routingservice/transit/model/TransitMode.java', import.meta.url), 'utf8');
  const names = source.match(/enum TransitMode \{\s*([A-Z, ]+)/)[1].split(',').map(name => name.trim());
  assert.deepEqual(TRANSIT_MODES.map(item => item.mode), names);
});
