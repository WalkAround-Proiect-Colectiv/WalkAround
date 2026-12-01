import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { latLngToCell } from 'h3-js';
import {
  approachPhrase,
  arrivalPhrase,
  dangerAheadPhrase,
  dangerClearPhrase,
  dangerEnterPhrase,
  dangerLeavePhrase,
  formatDistance,
  immediatePhrase,
  startPhrase,
} from '../src/audio-directions/phrases.ts';
import {
  advanceTracker,
  collectPrefetchPhrases,
  createTracker,
} from '../src/audio-directions/tracker.ts';
import {
  advanceDangerTracker,
  buildDangerIndex,
  createDangerTracker,
} from '../src/audio-directions/dangerTracker.ts';
import { buildTtsPath, buildTtsUrl } from '../src/audio-directions/api/ttsApi.ts';
import { environment } from '../src/config/environment.ts';

const originalApiBaseUrl = environment.apiBaseUrl;
afterEach(() => {
  environment.apiBaseUrl = originalApiBaseUrl;
});

test('phrases format distances, maneuvers, and danger categories cleanly', () => {
  assert.equal(formatDistance(0), '10 meters');
  assert.equal(formatDistance(34), '30 meters');
  assert.equal(formatDistance(36), '40 meters');
  assert.equal(formatDistance(Number.NaN), '10 meters');
  assert.equal(formatDistance(Number.POSITIVE_INFINITY), '10 meters');

  assert.equal(
    approachPhrase({ instruction: 'Turn left', verbalAlert: 'Turn  left onto Main St', distanceMeters: 50, coordinate: [23.59, 46.77] }, 44),
    'In 40 meters, turn left onto Main St',
  );
  assert.equal(
    approachPhrase({ instruction: '  ', verbalAlert: '  ', distanceMeters: 10, coordinate: [23.59, 46.77] }, 20),
    '',
  );
  assert.equal(
    immediatePhrase({ instruction: 'Turn right', verbalPre: 'Turn   right now', distanceMeters: 15, coordinate: [23.59, 46.77] }),
    'Turn right now',
  );

  assert.equal(startPhrase(), 'Proceed along the highlighted route.');
  assert.equal(startPhrase(null), 'Proceed along the highlighted route.');
  assert.equal(
    startPhrase({ instruction: 'Head north', verbalPre: 'Walk north', distanceMeters: 100, coordinate: [23.59, 46.77] }),
    'Walk north',
  );
  assert.equal(arrivalPhrase(), 'You have arrived at your destination');

  assert.equal(dangerEnterPhrase(), 'Caution. You are entering a dangerous area.');
  assert.equal(
    dangerEnterPhrase(['CRIME']),
    'Caution. You are entering a dangerous area. Reported for high crime rate.',
  );
  assert.equal(
    dangerAheadPhrase(84, ['CRIME', 'NO_LIGHTING', 'SLIPPERY_PATH']),
    'Caution. Dangerous area in 80 meters. Reported for high crime rate, no public lighting and slippery path.',
  );
  assert.equal(dangerLeavePhrase(), 'You have left the dangerous area.');
  assert.equal(dangerClearPhrase(), 'No dangerous areas reported along your route.');
});

test('maneuver tracker handles prefetching, approach/immediate announcements, and receding skip', () => {
  const single = createTracker([{ instruction: 'Arrive', distanceMeters: 10, coordinate: [23.59, 46.77] }]);
  assert.equal(single.currentIndex, 0);

  const route = [
    { instruction: 'Start', verbalPre: 'Head north', distanceMeters: 100, coordinate: [23.59, 46.77] },
    { instruction: 'Turn left', verbalAlert: 'Turn left', verbalPre: 'Turn left now', distanceMeters: 50, coordinate: [23.59, 46.771] },
    { instruction: 'Turn right', verbalAlert: 'Turn right', verbalPre: 'Turn right now', distanceMeters: 50, coordinate: [23.591, 46.771] },
    { instruction: 'Arrive at destination', distanceMeters: 0, coordinate: [23.591, 46.772], type: 4 },
  ];
  const tracker = createTracker(route);
  assert.equal(tracker.currentIndex, 1);
  assert.deepEqual(collectPrefetchPhrases(tracker), ['In 50 meters, turn left', 'Turn left now']);

  // ~35m south of maneuver 1 (46.771 - 0.000315 = 46.770685)
  const approachStep = advanceTracker(tracker, { lat: 46.770685, lng: 23.59 });
  assert.equal(approachStep.announcements.length, 1);
  assert.match(approachStep.announcements[0], /^In \d+ meters, turn left$/);
  assert.equal(tracker.currentIndex, 1);

  // ~13.3m south of maneuver 1 -> immediate phrase, index still 1 (>12m)
  const immediateStep = advanceTracker(tracker, { lat: 46.77088, lng: 23.59 });
  assert.deepEqual(immediateStep.announcements, ['Turn left now']);
  assert.equal(tracker.currentIndex, 1);

  // ~5m south of maneuver 1 -> advances to maneuver 2 without repeating immediate
  const advanceStep = advanceTracker(tracker, { lat: 46.770955, lng: 23.59 });
  assert.deepEqual(advanceStep.announcements, []);
  assert.equal(tracker.currentIndex, 2);

  // First sight at ~17m (< 20m SKIP_APPROACH_METERS, > 15m) skips approach for maneuver 2
  const skipApproachStep = advanceTracker(tracker, { lat: 46.771, lng: 23.59078 });
  assert.deepEqual(skipApproachStep.announcements, []);
  assert.equal(tracker.states[2].approachSpoken, true);

  // Moving away (> 50m APPROACH_METERS and > minDistance + 8m) skips maneuver 2 and stops at destination maneuver 3
  const recedingStep = advanceTracker(tracker, { lat: 46.771, lng: 23.5902 });
  assert.deepEqual(recedingStep.announcements, []);
  assert.equal(tracker.currentIndex, 3);
  assert.deepEqual(collectPrefetchPhrases(tracker), []);
});

test('danger tracker announces entering, leaving after 2 outside checks, and ahead warnings', () => {
  assert.equal(buildDangerIndex([]), null);
  assert.equal(buildDangerIndex([{ h3Index: '' }]), null);

  const cell = latLngToCell(46.775, 23.595, 9);
  const index = buildDangerIndex([{ h3Index: cell, topCategories: ['CRIME'] }]);
  assert.ok(index);
  const cellLat = index.centers[0].lat;
  const cellLng = index.centers[0].lng;

  const tracker = createDangerTracker();
  assert.deepEqual(advanceDangerTracker(tracker, null, null, [], true), [dangerClearPhrase()]);
  assert.deepEqual(advanceDangerTracker(tracker, null, null, [], false), []);

  // Route passing from south (~555m away) to the danger cell center
  const route = [
    [cellLng, cellLat - 0.005],
    [cellLng, cellLat],
  ];
  const farWarning = advanceDangerTracker(tracker, index, { lat: cellLat - 0.005, lng: cellLng }, route);
  assert.equal(farWarning.length, 1);
  assert.match(farWarning[0], /^Caution\. Dangerous area in \d+ meters\./);
  assert.deepEqual(advanceDangerTracker(tracker, index, { lat: cellLat - 0.005, lng: cellLng }, route), []);

  // Close warning (~245m from center, ~70-95m from H3 res-9 edge -> <= 120m)
  const closeWarning = advanceDangerTracker(tracker, index, { lat: cellLat - 0.0022, lng: cellLng }, route);
  assert.equal(closeWarning.length, 1);
  assert.match(closeWarning[0], /^Caution\. Dangerous area in \d+ meters\./);
  assert.deepEqual(advanceDangerTracker(tracker, index, { lat: cellLat - 0.0022, lng: cellLng }, route), []);

  // Enter the zone -> enter phrase once
  assert.deepEqual(
    advanceDangerTracker(tracker, index, { lat: cellLat, lng: cellLng }, route),
    [dangerEnterPhrase(['CRIME'])],
  );
  assert.deepEqual(advanceDangerTracker(tracker, index, { lat: cellLat, lng: cellLng }, route), []);

  // Leave requires 2 consecutive outside confirmations
  assert.deepEqual(advanceDangerTracker(tracker, index, { lat: 46.77, lng: cellLng }, route), []);
  assert.deepEqual(
    advanceDangerTracker(tracker, index, { lat: 46.77, lng: cellLng }, route),
    [dangerLeavePhrase()],
  );
});

test('ttsApi builds encoded TTS paths and respects apiBaseUrl configuration', () => {
  assert.equal(buildTtsPath('  Turn left now  '), '/api/v1/tts?text=Turn%20left%20now');
  environment.apiBaseUrl = '';
  assert.equal(buildTtsUrl('Turn left'), null);
  environment.apiBaseUrl = 'https://api.example.test';
  assert.equal(buildTtsUrl('   '), null);
  assert.equal(buildTtsUrl('  Turn left  '), 'https://api.example.test/api/v1/tts?text=Turn%20left');
});
