import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../src/config/environment.ts';
import { signIn, signOut } from '../src/login/api/session.ts';
import {
  forwardGroupChatMessage,
  getGroupChatMedia,
  sendGroupChatLocation,
} from '../src/tripplan/api/groupChat.ts';
import {
  assignGroupMemberRole,
  GroupRole,
  listGroupMembers,
} from '../src/tripplan/api/tripGroups.ts';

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

test('forwardGroupChatMessage posts forward payload with auth header and propagates ApiError detail', async () => {
  await authenticate();

  let capturedUrl = null;
  let capturedInit = null;
  const forwarded = {
    id: 'msg-2',
    conversationId: 'target-group',
    sequence: 10,
    senderId: 'u1',
    senderName: 'Ana',
    body: 'Hello',
    createdAt: '2026-12-08T10:00:00Z',
    messageType: 'TEXT',
    poll: null,
    image: null,
    video: null,
    forwarded: true,
  };

  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return Response.json(forwarded, { status: 201 });
  };

  const result = await forwardGroupChatMessage('target-group', 'msg-2', 'source-group', 'msg-1');
  assert.equal(capturedUrl, 'https://api.example.test/api/trip-plan-groups/target-group/chat/messages/forward');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(new Headers(capturedInit.headers).get('Authorization'), 'Bearer access-1');
  assert.deepEqual(JSON.parse(capturedInit.body), {
    messageId: 'msg-2',
    sourceGroupId: 'source-group',
    sourceMessageId: 'msg-1',
  });
  assert.equal(result.forwarded, true);

  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Poll messages cannot be forwarded' }), {
    status: 400,
    headers: { 'Content-Type': 'application/problem+json' },
  });
  await assert.rejects(
    forwardGroupChatMessage('target-group', 'msg-3', 'source-group', 'poll-1'),
    /Poll messages cannot be forwarded/,
  );
});

test('getGroupChatMedia requests media page with type, limit=24, and optional beforeSequence', async () => {
  await authenticate();

  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json({ items: [], nextBeforeSequence: null });
  };

  const firstPage = await getGroupChatMedia('group 1', 'IMAGE');
  assert.deepEqual(firstPage, { items: [], nextBeforeSequence: null });
  await getGroupChatMedia('group 1', 'VIDEO', 42);

  assert.deepEqual(urls, [
    'https://api.example.test/api/trip-plan-groups/group%201/chat/media?type=IMAGE&limit=24',
    'https://api.example.test/api/trip-plan-groups/group%201/chat/media?type=VIDEO&limit=24&beforeSequence=42',
  ]);
});

test('sendGroupChatLocation posts LOCATION message with coordinates and optional replyToMessageId', async () => {
  await authenticate();

  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), method: init.method, body: JSON.parse(init.body) });
    return Response.json({
      id: requests[requests.length - 1].body.messageId,
      conversationId: 'g1',
      sequence: 5,
      senderId: 'u1',
      senderName: 'Ana',
      body: requests[requests.length - 1].body.body,
      createdAt: '2026-12-08T10:00:00Z',
      messageType: 'LOCATION',
      poll: null,
      image: null,
      video: null,
      location: requests[requests.length - 1].body.location,
    }, { status: 201 });
  };

  const loc = { latitude: 46.77, longitude: 23.59, title: 'Central Park', description: 'Cluj' };
  await sendGroupChatLocation('g1', 'loc-1', 'Meet here', loc);
  await sendGroupChatLocation('g1', 'loc-2', 'Or here', loc, {
    messageId: 'parent-1',
    senderName: 'Bob',
    messageType: 'TEXT',
    preview: 'Where?',
  });

  assert.equal(requests[0].url, 'https://api.example.test/api/trip-plan-groups/g1/chat/messages/locations');
  assert.equal(requests[0].method, 'POST');
  assert.deepEqual(requests[0].body, {
    messageId: 'loc-1',
    body: 'Meet here',
    messageType: 'LOCATION',
    location: loc,
  });
  assert.deepEqual(requests[1].body, {
    messageId: 'loc-2',
    body: 'Or here',
    messageType: 'LOCATION',
    location: loc,
    replyToMessageId: 'parent-1',
  });
});

test('listGroupMembers and assignGroupMemberRole call member endpoints and map errors', async () => {
  await authenticate();

  const members = [
    { userId: 'u1', displayName: 'Ana', role: GroupRole.ADMIN, joinedAt: '2026-12-01T10:00:00Z' },
    { userId: 'u2', displayName: 'Bob', role: GroupRole.MEMBER, joinedAt: '2026-12-02T10:00:00Z' },
  ];
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body });
    if (String(url).endsWith('/members')) {
      return Response.json(members);
    }
    return new Response(null, { status: 204 });
  };

  const listed = await listGroupMembers('g1');
  assert.deepEqual(listed, members);

  await assignGroupMemberRole('g1', 'u2', GroupRole.ADMIN);
  assert.equal(calls[0].url, 'https://api.example.test/api/trip-plan-groups/g1/members');
  assert.equal(calls[1].url, 'https://api.example.test/api/trip-plan-groups/g1/members/u2/role');
  assert.equal(calls[1].method, 'PUT');
  assert.deepEqual(JSON.parse(calls[1].body), { role: 'ADMIN' });

  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Only group admins can assign roles' }), {
    status: 403,
    headers: { 'Content-Type': 'application/problem+json' },
  });
  await assert.rejects(
    assignGroupMemberRole('g1', 'u2', GroupRole.ADMIN),
    /Only group admins can assign roles/,
  );
});
