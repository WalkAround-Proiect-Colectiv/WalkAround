import { ApiError, jsonPost } from '../../login/api/http';
import { authenticatedRequest } from '../../login/api/session';
import type { CreatedTripGroup } from './tripGroups';
import type { DirectInviteStatus } from './directInviteText';

export interface DirectInviteSummary {
  id: string;
  username: string;
  displayName: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface InviteCandidate {
  username: string;
  displayName: string | null;
  /** An invitation is already waiting for this user. */
  invited: boolean;
}

export interface ReceivedDirectInvite {
  id: string;
  groupId: string;
  groupName: string;
  invitedByName: string;
  createdAt: string;
  expiresAt: string;
  status: DirectInviteStatus;
}

async function call<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    return await authenticatedRequest<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.detail) throw new Error(error.detail);
    throw error;
  }
}

const group = (groupId: string) => `/api/trip-plan-groups/${encodeURIComponent(groupId)}`;
const received = '/api/trip-group-direct-invitations';

export const inviteByUsername = (groupId: string, username: string) =>
  call<DirectInviteSummary>(`${group(groupId)}/direct-invitations`, jsonPost({ username }));

export const listWaitingInvites = (groupId: string) =>
  call<DirectInviteSummary[]>(`${group(groupId)}/direct-invitations`);

export const cancelDirectInvite = (groupId: string, inviteId: string) =>
  call<void>(`${group(groupId)}/direct-invitations/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });

export const suggestInvitees = (groupId: string, query: string) =>
  call<InviteCandidate[]>(`${group(groupId)}/invite-candidates?${new URLSearchParams({ query })}`);

export const listReceivedInvites = () => call<ReceivedDirectInvite[]>(received);

export const getReceivedInvite = (inviteId: string) =>
  call<ReceivedDirectInvite>(`${received}/${encodeURIComponent(inviteId)}`);

export const acceptDirectInvite = (inviteId: string) =>
  call<CreatedTripGroup>(`${received}/${encodeURIComponent(inviteId)}/accept`, { method: 'POST' });

export const declineDirectInvite = (inviteId: string) =>
  call<void>(`${received}/${encodeURIComponent(inviteId)}/decline`, { method: 'POST' });
