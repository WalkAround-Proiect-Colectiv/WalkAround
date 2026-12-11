import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { ApiError } from '../../login/api/http';
import { authenticatedRequest } from '../../login/api/session';
import type { GroupChatReply } from './chatReplies';
import { replyRequest } from './chatReplies';
import { voiceFileName, type VoiceClip } from '../voice/voiceMessage';

export interface GroupChatMessage {
  id: string;
  conversationId: string;
  sequence: number;
  senderId: string | null;
  senderName: string;
  body: string;
  createdAt: string;
  messageType: 'TEXT' | 'POLL' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION' | 'VOICE';
  document?: { fileName: string; contentType: string; sizeBytes: number } | null;
  poll: GroupChatPoll | null;
  image: GroupChatImage | null;
  video: GroupChatVideo | null;
  location?: GroupChatLocation | null;
  voice?: GroupChatVoice | null;
  replyTo?: GroupChatReply | null;
  forwarded?: boolean;
}

export interface GroupChatVoice {
  contentType: string;
  durationSeconds: number;
  sizeBytes: number;
}

export interface GroupChatImage {
  url: string;
  width: number;
  height: number;
}

export interface GroupChatVideo {
  url: string;
  durationSeconds: number;
}

export interface GroupChatLocation {
  latitude: number;
  longitude: number;
  title: string;
  description: string;
}

export interface GroupChatPoll {
  revision: number;
  closedAt: string | null;
  selectedOptionId: string | null;
  options: { id: string; label: string; votes: number }[];
}

export interface GroupChatEvent {
  eventSequence: number;
  message: GroupChatMessage;
}

export interface GroupChatSocketTicket {
  token: string;
  conversationId: string;
  expiresAt: string;
}

async function chatRequest<T>(path: string, options: RequestInit = {},
                              timeoutMs = 15000): Promise<T> {
  try {
    return await authenticatedRequest<T>(path, options, 'json', timeoutMs);
  } catch (error) {
    if (error instanceof ApiError && error.detail) throw new Error(error.detail);
    throw error;
  }
}

const chatPath = (groupId: string) => `/api/trip-plan-groups/${encodeURIComponent(groupId)}/chat`;
const IMAGE_UPLOAD_TIMEOUT_MS = 60000;

export function getGroupChatTicket(groupId: string): Promise<GroupChatSocketTicket> {
  return chatRequest(`${chatPath(groupId)}/socket-ticket`);
}

export function getGroupChatMessages(groupId: string, options: {
  afterSequence?: number;
  beforeSequence?: number;
  limit?: number;
} = {}): Promise<GroupChatMessage[]> {
  const query = new URLSearchParams();
  if (options.afterSequence !== undefined) query.set('afterSequence', String(options.afterSequence));
  if (options.beforeSequence !== undefined) query.set('beforeSequence', String(options.beforeSequence));
  if (options.limit !== undefined) query.set('limit', String(options.limit));
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  return chatRequest(`${chatPath(groupId)}/messages${suffix}`);
}

export function sendGroupChatMessage(groupId: string, messageId: string,
                                     body: string, messageType: 'TEXT' | 'POLL' = 'TEXT',
                                     options?: string[], replyTo?: GroupChatReply | null): Promise<GroupChatMessage> {
  return chatRequest(`${chatPath(groupId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId, body, messageType, options, ...replyRequest(replyTo) }),
  });
}

export function sendGroupChatImage(groupId: string, messageId: string,
                                   caption: string, image: ImagePickerAsset,
                                   replyTo?: GroupChatReply | null): Promise<GroupChatMessage> {
  const body = new FormData();
  body.append('messageId', messageId);
  body.append('caption', caption);
  if (replyTo) body.append('replyToMessageId', replyTo.messageId);
  if (Platform.OS === 'web') {
    if (!image.file) throw new Error('Could not read the selected image. Choose it again.');
    body.append('image', image.file, image.fileName ?? 'chat.jpg');
  } else {
    body.append('image', {
      uri: image.uri,
      name: image.fileName ?? 'chat.jpg',
      type: image.mimeType ?? 'image/jpeg',
    } as unknown as Blob);
  }
  return chatRequest(`${chatPath(groupId)}/messages/images`, { method: 'POST', body }, IMAGE_UPLOAD_TIMEOUT_MS);
}

export function sendGroupChatVideo(groupId: string, messageId: string,
                                   caption: string, video: ImagePickerAsset): Promise<GroupChatMessage> {
  const body = new FormData();
  body.append('messageId', messageId);
  body.append('caption', caption);
  if (Platform.OS === 'web') {
    if (!video.file) throw new Error('Could not read the selected video. Choose it again.');
    body.append('video', video.file, video.fileName ?? 'chat.mp4');
  } else {
    body.append('video', {
      uri: video.uri,
      name: video.fileName ?? 'chat.mp4',
      type: video.mimeType ?? 'video/mp4',
    } as unknown as Blob);
  }
  return chatRequest(`${chatPath(groupId)}/messages/videos`, { method: 'POST', body }, 60000);
}

export function getGroupChatImageUrl(groupId: string, messageId: string): Promise<GroupChatImage> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/image-url`);
}

export function getGroupChatVideoUrl(groupId: string, messageId: string): Promise<GroupChatVideo> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/video-url`);
}

export function sendGroupChatDocument(groupId: string, messageId: string, caption: string,
                                     document: DocumentPickerAsset, replyTo?: GroupChatReply | null): Promise<GroupChatMessage> {
  const body = new FormData();
  body.append('messageId', messageId);
  body.append('caption', caption);
  if (replyTo) body.append('replyToMessageId', replyTo.messageId);
  if (Platform.OS === 'web') {
    if (!document.file) throw new Error('Could not read the document. Choose it again.');
    body.append('document', document.file, document.name);
  } else {
    body.append('document', { uri: document.uri, name: document.name,
      type: document.mimeType ?? 'application/octet-stream' } as unknown as Blob);
  }
  return chatRequest(`${chatPath(groupId)}/messages/documents`, { method: 'POST', body }, 60000);
}

export function getGroupChatDocumentUrl(groupId: string, messageId: string): Promise<{ url: string }> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/document-url`);
}

export async function sendGroupChatVoice(
  groupId: string,
  messageId: string,
  clip: VoiceClip,
  replyTo?: GroupChatReply | null,
): Promise<GroupChatMessage> {
  const body = new FormData();
  body.append('messageId', messageId);
  body.append('durationSeconds', String(clip.durationSeconds));
  if (replyTo) body.append('replyToMessageId', replyTo.messageId);
  if (Platform.OS === 'web') {
    const blob = await (await fetch(clip.uri)).blob();
    body.append('audio', blob, voiceFileName(clip.mimeType));
  } else {
    body.append('audio', {
      uri: clip.uri,
      name: voiceFileName(clip.mimeType),
      type: clip.mimeType,
    } as unknown as Blob);
  }
  return chatRequest(`${chatPath(groupId)}/messages/voice`, { method: 'POST', body }, 60000);
}

export function getGroupChatVoiceUrl(groupId: string, messageId: string): Promise<{ url: string }> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/voice-url`);
}

export function sendGroupChatLocation(groupId: string, messageId: string,
                                      body: string, location: GroupChatLocation,
                                      replyTo?: GroupChatReply | null): Promise<GroupChatMessage> {
  return chatRequest(`${chatPath(groupId)}/messages/locations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId, body, messageType: 'LOCATION', location, ...replyRequest(replyTo) }),
  });
}

export function voteInGroupChatPoll(groupId: string, messageId: string,
                                    optionId: string): Promise<GroupChatMessage> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/votes`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ optionId }),
  });
}

export function closeGroupChatPoll(groupId: string, messageId: string): Promise<GroupChatMessage> {
  return chatRequest(`${chatPath(groupId)}/messages/${encodeURIComponent(messageId)}/poll/closure`, {
    method: 'PUT',
  });
}

export function getGroupChatEventCursor(groupId: string): Promise<{ eventSequence: number }> {
  return chatRequest(`${chatPath(groupId)}/events/cursor`);
}

export function getGroupChatEvents(groupId: string, afterEventSequence: number,
                                   limit: number): Promise<GroupChatEvent[]> {
  const query = new URLSearchParams({ afterEventSequence: String(afterEventSequence), limit: String(limit) });
  return chatRequest(`${chatPath(groupId)}/events?${query.toString()}`);
}

export type GroupChatMediaType = 'IMAGE' | 'VIDEO' | 'DOCUMENT';
export interface GroupChatMediaPage {
  items: GroupChatMessage[];
  nextBeforeSequence: number | null;
}

export function getGroupChatMedia(groupId: string, type: GroupChatMediaType,
                                  beforeSequence?: number): Promise<GroupChatMediaPage> {
  const query = new URLSearchParams({ type, limit: '24' });
  if (beforeSequence !== undefined) query.set('beforeSequence', String(beforeSequence));
  return chatRequest(`${chatPath(groupId)}/media?${query}`);
}

export function forwardGroupChatMessage(
  targetGroupId: string,
  messageId: string,
  sourceGroupId: string,
  sourceMessageId: string,
): Promise<GroupChatMessage> {
  return chatRequest(`${chatPath(targetGroupId)}/messages/forward`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageId, sourceGroupId, sourceMessageId }),
  });
}