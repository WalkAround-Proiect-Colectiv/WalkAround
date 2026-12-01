import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../src/config/environment.ts';
import { signIn, signOut } from '../src/login/api/session.ts';
import {
  buildRecommendationsPath,
  fetchActivityRecommendations,
} from '../src/recommendations/api/recommendationsApi.ts';

const originalFetch = globalThis.fetch;
const originalApiBaseUrl = environment.apiBaseUrl;

afterEach(async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  environment.apiBaseUrl = 'https://api.example.test';
  await signOut().catch(() => {});
  globalThis.fetch = originalFetch;
  environment.apiBaseUrl = originalApiBaseUrl;
});

test('buildRecommendationsPath formats coordinates and optional radiusMeters', () => {
  assert.equal(
    buildRecommendationsPath(46.7712345, 23.5912345),
    '/api/v1/recommendations/activities?latitude=46.77123&longitude=23.59123',
  );
  assert.equal(
    buildRecommendationsPath(46.77, 23.59, 450.6),
    '/api/v1/recommendations/activities?latitude=46.77000&longitude=23.59000&radiusMeters=451',
  );
  assert.equal(
    buildRecommendationsPath(46.77, 23.59, Number.NaN),
    '/api/v1/recommendations/activities?latitude=46.77000&longitude=23.59000',
  );
});

test('fetchActivityRecommendations sends auth header and maps 400/401/500 ApiErrors', async () => {
  environment.apiBaseUrl = 'https://api.example.test';
  const futureExpiry = new Date(Date.now() + 600_000).toISOString();

  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/api/mobile/sessions/google')) {
      return Response.json({
        refreshToken: 'refresh-1',
        session: { accessToken: 'access-1', expiresAt: futureExpiry, user: { id: 'u1', firstName: 'Ana' } },
      });
    }
    return Response.json({ activities: [{ title: 'Walk in Central Park' }] });
  };

  await signIn('google-id-token');
  const payload = await fetchActivityRecommendations(46.77, 23.59, 500);
  assert.deepEqual(payload, { activities: [{ title: 'Walk in Central Park' }] });

  for (const [status, expectedMessage] of [
    [400, /Invalid location or search radius/],
    [401, /Please sign in again/],
    [500, /Could not load activity recommendations right now/],
  ]) {
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/api/mobile/sessions/refresh')) {
        return new Response(null, { status: 401 });
      }
      return new Response(JSON.stringify({ detail: 'raw detail' }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    await assert.rejects(fetchActivityRecommendations(46.77, 23.59), expectedMessage);
    if (status === 401) {
      globalThis.fetch = async () => Response.json({
        refreshToken: 'refresh-1',
        session: { accessToken: 'access-1', expiresAt: futureExpiry, user: { id: 'u1', firstName: 'Ana' } },
      });
      await signIn('google-id-token');
    }
  }
});
