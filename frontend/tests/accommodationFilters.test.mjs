import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../src/config/environment.ts';
import { signIn, signOut } from '../src/login/api/session.ts';
import { saveTripPlan, searchAccommodations } from '../src/tripplan/api/tripPlanning.ts';

const originalFetch = globalThis.fetch;
const originalApiBaseUrl = environment.apiBaseUrl;

async function authenticate() {
  environment.apiBaseUrl = 'https://api.example.test';
  const futureExpiry = new Date(Date.now() + 600_000).toISOString();
  globalThis.fetch = async () => Response.json({
    refreshToken: 'refresh-1',
    session: { accessToken: 'access-1', expiresAt: futureExpiry, user: { id: 'u1', firstName: 'Ana' } },
  });
  await signIn('google-id-token');
}

afterEach(async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  environment.apiBaseUrl = 'https://api.example.test';
  await signOut().catch(() => {});
  globalThis.fetch = originalFetch;
  environment.apiBaseUrl = originalApiBaseUrl;
});

test('searchAccommodations serializes filters and sortOrder and handles error responses', async () => {
  await authenticate();

  let capturedUrl = null;
  let capturedInit = null;
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return Response.json([{ name: 'Hotel Central', totalPrice: 240 }]);
  };

  const input = {
    destinationCity: 'Cluj-Napoca',
    countryCode: 'RO',
    checkInDate: '2026-12-20',
    stayingNights: 3,
    adults: 2,
    budget: 300,
    propertyTypes: ['BOUTIQUE_HOTEL', 'APARTMENT_HOTEL'],
    minimumGuestRating: 'AT_LEAST_4_0',
    amenities: ['FREE_WIFI', 'FREE_BREAKFAST'],
    sortOrder: 'HIGHEST_RATING',
  };

  const results = await searchAccommodations(input);
  assert.equal(capturedUrl, 'https://api.example.test/api/trip-plans/accommodation-searches');
  assert.equal(capturedInit.method, 'POST');
  assert.deepEqual(JSON.parse(capturedInit.body), input);
  assert.deepEqual(results, [{ name: 'Hotel Central', totalPrice: 240 }]);

  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Invalid filter' }), {
    status: 400,
    headers: { 'Content-Type': 'application/problem+json' },
  });
  await assert.rejects(searchAccommodations(input), /Invalid filter/);

  globalThis.fetch = async () => new Response(null, { status: 401 });
  await assert.rejects(searchAccommodations(input), /session has expired/i);

  await authenticate();
  globalThis.fetch = async () => { throw new TypeError('Network down'); };
  await assert.rejects(searchAccommodations(input), /Could not reach WalkAround/);
});

test('saveTripPlan posts accommodation filter preferences to personal and group endpoints', async () => {
  await authenticate();

  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method, body: JSON.parse(init.body) });
    return Response.json({ id: 'plan-1', ...calls[calls.length - 1].body });
  };

  const payload = {
    destinationCity: 'Brasov',
    countryCode: 'RO',
    departureFrom: '2026-12-20',
    departureUntil: '2026-12-22',
    stayingNights: 2,
    adults: 2,
    ticketOption: 'ROUND_TRIP',
    transportBudget: 150,
    accommodationBudget: 250,
    accommodationPropertyTypes: ['RESORT'],
    accommodationMinimumGuestRating: 'AT_LEAST_4_5',
    accommodationAmenities: ['SPA', 'POOL'],
    accommodationSortOrder: 'MOST_REVIEWED',
  };

  await saveTripPlan(payload);
  await saveTripPlan(payload, 'group 1');

  assert.equal(calls[0].url, 'https://api.example.test/api/trip-plans');
  assert.equal(calls[1].url, 'https://api.example.test/api/trip-plan-groups/group%201/plans');
  assert.deepEqual(calls[0].body.accommodationPropertyTypes, ['RESORT']);
  assert.equal(calls[0].body.accommodationMinimumGuestRating, 'AT_LEAST_4_5');
  assert.deepEqual(calls[0].body.accommodationAmenities, ['SPA', 'POOL']);
  assert.equal(calls[0].body.accommodationSortOrder, 'MOST_REVIEWED');
});
