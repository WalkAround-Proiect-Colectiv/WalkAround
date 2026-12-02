import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../src/config/environment.ts';
import { ApiError, jsonPost, request } from '../src/login/api/http.ts';
import {
  authenticatedRequest,
  getSession,
  signIn,
  signOut,
  subscribe,
  updateSessionUser,
} from '../src/login/api/session.ts';
import {
  publishGroupPlanSaved,
  subscribeToGroupPlanSaves,
} from '../src/tripplan/api/groupPlanNotifications.ts';

const originalFetch = globalThis.fetch;
const originalApiBaseUrl = environment.apiBaseUrl;

afterEach(async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  environment.apiBaseUrl = 'https://api.example.test';
  await signOut().catch(() => {});
  globalThis.fetch = originalFetch;
  environment.apiBaseUrl = originalApiBaseUrl;
});

test('http request handles JSON, 204, blob, ApiError mapping, network errors, and timeouts', async () => {
  assert.deepEqual(jsonPost({ hello: 'world' }), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hello: 'world' }),
  });

  environment.apiBaseUrl = '';
  await assert.rejects(request('/api/test'), /WalkAround is currently unavailable/);

  environment.apiBaseUrl = 'https://api.example.test';
  globalThis.fetch = async () => Response.json({ ok: true });
  assert.deepEqual(await request('/api/test'), { ok: true });

  globalThis.fetch = async () => new Response(null, { status: 204 });
  assert.equal(await request('/api/test'), undefined);

  globalThis.fetch = async () => new Response('hello-blob', { status: 200 });
  const blob = await request('/api/blob', {}, 'blob');
  assert.equal(await blob.text(), 'hello-blob');

  for (const [status, expected] of [
    [400, /could not be processed/],
    [401, /session has expired/],
    [403, /do not have permission/],
    [404, /not found/],
    [503, /temporarily unavailable/],
    [500, /request failed/],
  ]) {
    globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'server detail' }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
    await assert.rejects(
      request('/api/err'),
      (err) => err instanceof ApiError && err.status === status && err.detail === 'server detail' && expected.test(err.message),
    );
  }

  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(request('/api/net'), /Could not reach WalkAround/);

  globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
  await assert.rejects(request('/api/slow', {}, 'json', 20), /timed out/);
});

test('session manages signIn, updateSessionUser, 401 refresh retry, and signOut', async () => {
  environment.apiBaseUrl = 'https://api.example.test';
  const futureExpiry = new Date(Date.now() + 600_000).toISOString();
  const seenSessions = [];
  const unsubscribe = subscribe(() => { seenSessions.push(getSession()?.accessToken ?? null); });

  let protectedAttempts = 0;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target.endsWith('/api/mobile/sessions/google')) {
      return Response.json({
        refreshToken: 'refresh-1',
        session: { accessToken: 'access-1', expiresAt: futureExpiry, user: { id: 'u1', firstName: 'Ana' } },
      });
    }
    if (target.endsWith('/api/mobile/sessions/refresh')) {
      return Response.json({
        refreshToken: 'refresh-2',
        session: { accessToken: 'access-2', expiresAt: futureExpiry, user: { id: 'u1', firstName: 'Ana' } },
      });
    }
    if (target.endsWith('/api/protected')) {
      protectedAttempts += 1;
      if (protectedAttempts === 1) {
        assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer access-1');
        return new Response(null, { status: 401 });
      }
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer access-2');
      return Response.json({ value: 42 });
    }
    return new Response(null, { status: 204 });
  };

  await signIn('google-token');
  assert.equal(getSession()?.accessToken, 'access-1');

  updateSessionUser({ id: 'u1', firstName: 'Elena' });
  assert.equal(getSession()?.user.firstName, 'Elena');

  const data = await authenticatedRequest('/api/protected');
  assert.deepEqual(data, { value: 42 });
  assert.equal(protectedAttempts, 2);

  await signOut();
  assert.equal(getSession(), null);
  unsubscribe();
  assert.deepEqual(seenSessions, ['access-1', 'access-1', 'access-2', null]);
});

test('groupPlanNotifications delivers saved notices and stops after unsubscribe', () => {
  const notices = [];
  const unsub = subscribeToGroupPlanSaves((notice) => { notices.push(notice); });

  publishGroupPlanSaved({ groupId: 'g1', planId: 'p1' });
  unsub();
  publishGroupPlanSaved({ groupId: 'g2', planId: 'p2' });

  assert.deepEqual(notices, [{ groupId: 'g1', planId: 'p1' }]);
});
