import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../src/config/environment.ts';
import { signIn, signOut } from '../src/login/api/session.ts';
import { quoteMessage, readChatReply } from '../src/tripplan/api/chatReplies.ts';
import { getGroupChatVoiceUrl, sendGroupChatVoice } from '../src/tripplan/api/groupChat.ts';
import { createSerialQueue } from '../src/tripplan/voice/serialQueue.ts';
import {
  formatVoiceDuration,
  meteringToLevel,
  preferredWebMimeType,
  shouldRollOver,
  toDurationSeconds,
  voiceFileName,
  voiceWaveform,
} from '../src/tripplan/voice/voiceMessage.ts';
import { claimPlayback, releasePlayback } from '../src/tripplan/voice/voicePlayback.ts';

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

test('voice duration, rollover, metering, mime, filename, and waveform helpers behave as expected', () => {
  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(7), '0:07');
  assert.equal(formatVoiceDuration(59), '0:59');
  assert.equal(formatVoiceDuration(60), '1:00');
  assert.equal(formatVoiceDuration(125), '2:05');
  assert.equal(formatVoiceDuration(-5), '0:00');
  assert.equal(formatVoiceDuration(Number.NaN), '0:00');

  assert.equal(toDurationSeconds(0), 1);
  assert.equal(toDurationSeconds(-500), 1);
  assert.equal(toDurationSeconds(400), 1);
  assert.equal(toDurationSeconds(1001), 2);
  assert.equal(toDurationSeconds(59500), 60);
  assert.equal(toDurationSeconds(75000), 60);

  assert.equal(shouldRollOver(59999), false);
  assert.equal(shouldRollOver(60000), true);
  assert.equal(shouldRollOver(61200), true);
  assert.equal(shouldRollOver(Number.NaN), false);

  assert.equal(meteringToLevel(undefined), 0.08);
  assert.equal(meteringToLevel(-80), 0.08);
  assert.equal(meteringToLevel(-60), 0.08);
  assert.ok(Math.abs(meteringToLevel(-30) - 0.54) < 1e-6);
  assert.equal(meteringToLevel(0), 1);
  assert.equal(meteringToLevel(5), 1);

  assert.equal(preferredWebMimeType((type) => type === 'audio/mp4'), 'audio/mp4');
  assert.equal(preferredWebMimeType(() => false), 'audio/webm');
  assert.equal(voiceFileName('audio/mp4'), 'voice.m4a');
  assert.equal(voiceFileName('audio/webm'), 'voice.webm');

  const waveA1 = voiceWaveform('msg-1', 28);
  const waveA2 = voiceWaveform('msg-1', 28);
  const waveB = voiceWaveform('msg-2', 28);
  assert.equal(waveA1.length, 28);
  assert.deepEqual(waveA1, waveA2);
  assert.notDeepEqual(waveA1, waveB);
  assert.ok(waveA1.every((bar) => bar >= 0.25 && bar <= 1));
});

test('createSerialQueue executes tasks strictly in order and continues after failures', async () => {
  const queue = createSerialQueue();
  const events = [];

  const first = queue.enqueue(async () => {
    events.push('start-1');
    await new Promise((resolve) => setTimeout(resolve, 15));
    events.push('end-1');
  });

  const failing = queue.enqueue(async () => {
    events.push('start-2');
    throw new Error('upload failed');
  });

  const third = queue.enqueue(async () => {
    events.push('start-3');
    events.push('end-3');
  });

  await first;
  await assert.rejects(failing, /upload failed/);
  await third;

  assert.deepEqual(events, ['start-1', 'end-1', 'start-2', 'start-3', 'end-3']);
});

test('claimPlayback stops previous player and releasePlayback clears active handle', () => {
  let stoppedA = 0;
  let stoppedB = 0;
  const stopA = () => { stoppedA += 1; };
  const stopB = () => { stoppedB += 1; };

  claimPlayback(stopA);
  claimPlayback(stopA);
  assert.equal(stoppedA, 0);

  claimPlayback(stopB);
  assert.equal(stoppedA, 1);
  assert.equal(stoppedB, 0);

  releasePlayback(stopB);
  claimPlayback(stopA);
  assert.equal(stoppedB, 0);
  releasePlayback(stopA);
});

test('sendGroupChatVoice uploads multipart audio with auth header, handles ApiError, and getGroupChatVoiceUrl encodes path', async () => {
  await authenticate();

  let capturedUrl = null;
  let capturedInit = null;
  const savedMessage = {
    id: 'voice-1',
    conversationId: 'group-1',
    sequence: 12,
    senderId: 'u1',
    senderName: 'Ana',
    body: '',
    createdAt: '2026-12-12T00:00:00Z',
    messageType: 'VOICE',
    poll: null,
    image: null,
    video: null,
    voice: { contentType: 'audio/mp4', durationSeconds: 18, sizeBytes: 4096 },
  };

  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === 'blob:https://app.example.test/voice-clip-1') {
      return new Response(new Blob(['fake-audio'], { type: 'audio/mp4' }), { status: 200 });
    }
    capturedUrl = target;
    capturedInit = init;
    return Response.json(savedMessage, { status: 201 });
  };

  const result = await sendGroupChatVoice(
    'group-1',
    'voice-1',
    { uri: 'blob:https://app.example.test/voice-clip-1', durationSeconds: 18, mimeType: 'audio/mp4' },
    { messageId: 'parent-1', senderName: 'Dan', messageType: 'TEXT', preview: 'Hello' },
  );

  assert.equal(capturedUrl, 'https://api.example.test/api/trip-plan-groups/group-1/chat/messages/voice');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(new Headers(capturedInit.headers).get('Authorization'), 'Bearer access-1');
  const form = capturedInit.body;
  assert.ok(form instanceof FormData);
  assert.equal(form.get('messageId'), 'voice-1');
  assert.equal(form.get('durationSeconds'), '18');
  assert.equal(form.get('replyToMessageId'), 'parent-1');
  assert.equal(form.get('audio').name, 'voice.m4a');
  assert.equal(result.messageType, 'VOICE');

  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.startsWith('blob:')) {
      return new Response(new Blob(['fake-audio'], { type: 'audio/mp4' }), { status: 200 });
    }
    return new Response(JSON.stringify({ detail: 'Trip group was not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/problem+json' },
    });
  };
  await assert.rejects(
    sendGroupChatVoice(
      'group-1',
      'voice-2',
      { uri: 'blob:https://app.example.test/voice-clip-2', durationSeconds: 5, mimeType: 'audio/mp4' },
    ),
    /Trip group was not found/,
  );

  let playbackUrl = null;
  let playbackHeaders = null;
  globalThis.fetch = async (url, init) => {
    playbackUrl = String(url);
    playbackHeaders = init?.headers;
    return Response.json({ url: 'https://ik.example.test/voice.m4a?ik-t=1&ik-s=sig' });
  };

  const link = await getGroupChatVoiceUrl('group 1', 'voice/1');
  assert.equal(
    playbackUrl,
    'https://api.example.test/api/trip-plan-groups/group%201/chat/messages/voice%2F1/voice-url',
  );
  assert.equal(new Headers(playbackHeaders).get('Authorization'), 'Bearer access-1');
  assert.equal(link.url, 'https://ik.example.test/voice.m4a?ik-t=1&ik-s=sig');
});

test('readChatReply and quoteMessage support VOICE messages', () => {
  const parsed = readChatReply({
    messageId: 'voice-9',
    senderName: 'Ana',
    messageType: 'VOICE',
    preview: 'Voice message',
  });
  assert.deepEqual(parsed, {
    messageId: 'voice-9',
    senderName: 'Ana',
    messageType: 'VOICE',
    preview: 'Voice message',
  });

  const quoted = quoteMessage({
    id: 'voice-9',
    senderName: 'Ana',
    messageType: 'VOICE',
    body: '',
  });
  assert.deepEqual(quoted, {
    messageId: 'voice-9',
    senderName: 'Ana',
    messageType: 'VOICE',
    preview: 'Voice message',
  });
});
