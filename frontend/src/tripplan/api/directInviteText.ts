/** Pure helpers for invitations by username; no React or network, so they can be tested directly. */

export type DirectInviteStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';

const USERNAME = /^[A-Za-z0-9_]{3,50}$/;
const SUGGESTION = /^[A-Za-z0-9_]{2,50}$/;

/** The trimmed text when it is worth asking for suggestions, otherwise null. */
export function suggestionQuery(text: string): string | null {
  const trimmed = text.trim().replace(/^@/, '');
  return SUGGESTION.test(trimmed) ? trimmed : null;
}

/** The username to send, or an explanation of what is wrong with it. */
export function checkUsername(text: string): { username: string } | { error: string } {
  const trimmed = text.trim().replace(/^@/, '');
  if (!trimmed) return { error: 'Enter a username.' };
  if (!USERNAME.test(trimmed)) return { error: 'Usernames have 3 to 50 letters, numbers or underscores.' };
  return { username: trimmed };
}

/** What the invited user is told about an invitation that can no longer be answered. */
export function closedInviteMessage(status: DirectInviteStatus): string | null {
  switch (status) {
    case 'PENDING': return null;
    case 'ACCEPTED': return 'You already accepted this invitation.';
    case 'DECLINED': return 'You declined this invitation.';
    case 'CANCELLED': return 'The group admin cancelled this invitation.';
    case 'EXPIRED': return 'This invitation has expired. Ask the group admin to invite you again.';
  }
}

export function expiresText(iso: string): string {
  return `Expires ${new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

/** "Dana Ionescu (@dana_i)", or just "@dana_i" when the user has no name. */
export function personLabel(username: string, displayName: string | null): string {
  return displayName ? `${displayName} (@${username})` : `@${username}`;
}
