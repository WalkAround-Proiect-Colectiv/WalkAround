import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openNotificationTarget } from '../src/notifications/navigation.ts';
import {
  checkUsername, closedInviteMessage, personLabel, suggestionQuery,
} from '../src/tripplan/api/directInviteText.ts';

test('the invitation notification opens its own screen, and only with a valid id', () => {
  const pushed = [];
  const router = { push(target) { pushed.push(target); } };
  const invitationId = '01234567-89ab-cdef-0123-456789abcdef';
  assert.equal(openNotificationTarget({ key: 'trip_group_invite', params: { invitationId } }, router), true);
  assert.deepEqual(pushed.at(-1), { pathname: '/group-invitation', params: { invitationId } });
  for (const params of [{}, { invitationId: '../trip-groups' }, { invitationId: 'abc' }]) {
    assert.equal(openNotificationTarget({ key: 'trip_group_invite', params }, router), false);
  }
  assert.equal(pushed.length, 1);
});

test('the app uses the same target key and parameter as the backend', () => {
  const service = readFileSync(new URL('../../services/application-api/src/main/java/services/applicationapi/tripplan/service/tripgroup/TripGroupDirectInviteServiceImpl.java', import.meta.url), 'utf8');
  assert.match(service, /NOTIFICATION_TARGET = "trip_group_invite"/);
  assert.match(service, /Map\.of\("invitationId"/);
});

test('suggestions start after two valid characters', () => {
  assert.equal(suggestionQuery('d'), null);
  assert.equal(suggestionQuery(' da '), 'da');
  assert.equal(suggestionQuery('@dana'), 'dana');
  assert.equal(suggestionQuery('da%'), null);
  assert.equal(suggestionQuery('dana i'), null);
});

test('usernames are checked like on the profile page before sending', () => {
  assert.deepEqual(checkUsername(' @Dana_I '), { username: 'Dana_I' });
  assert.deepEqual(checkUsername(''), { error: 'Enter a username.' });
  assert.ok('error' in checkUsername('ab'));
  assert.ok('error' in checkUsername('a'.repeat(51)));
  assert.ok('error' in checkUsername('dana-i'));
});

test('closed invitations explain themselves; waiting ones do not', () => {
  assert.equal(closedInviteMessage('PENDING'), null);
  for (const status of ['ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED']) {
    assert.ok(closedInviteMessage(status)?.length > 0, status);
  }
});

test('people are shown by name and username', () => {
  assert.equal(personLabel('dana_i', 'Dana Ionescu'), 'Dana Ionescu (@dana_i)');
  assert.equal(personLabel('dana_i', null), '@dana_i');
});
