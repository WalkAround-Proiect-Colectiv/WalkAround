import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRedirectTarget, sanitizeRedirectPath } from '../src/login/api/redirect.ts';

test('sanitizeRedirectPath accepts safe internal paths and query strings', () => {
  assert.equal(sanitizeRedirectPath('/recommendations'), '/recommendations');
  assert.equal(
    sanitizeRedirectPath('/events/details?localityKey=cluj&eventKey=e1'),
    '/events/details?localityKey=cluj&eventKey=e1',
  );
  assert.equal(sanitizeRedirectPath(['/notifications', '/map']), '/notifications');
});

test('sanitizeRedirectPath rejects external, protocol-relative, control, and auth paths', () => {
  assert.equal(sanitizeRedirectPath(undefined), null);
  assert.equal(sanitizeRedirectPath(''), null);
  assert.equal(sanitizeRedirectPath('https://evil.com'), null);
  assert.equal(sanitizeRedirectPath('//evil.com'), null);
  assert.equal(sanitizeRedirectPath('/\\evil'), null);
  assert.equal(sanitizeRedirectPath('/map\nSet-Cookie: a=1'), null);
  assert.equal(sanitizeRedirectPath('/'), null);
  assert.equal(sanitizeRedirectPath('/login'), null);
  assert.equal(sanitizeRedirectPath('/login?foo=1'), null);
  assert.equal(sanitizeRedirectPath('/register'), null);
});

test('buildRedirectTarget omits root and map defaults and encodes deep-link params', () => {
  assert.equal(buildRedirectTarget('/', {}), null);
  assert.equal(buildRedirectTarget('/map', {}), null);
  assert.equal(
    buildRedirectTarget('/events/details', { localityKey: 'cluj', eventKey: 'e1' }),
    '/events/details?localityKey=cluj&eventKey=e1',
  );
});
