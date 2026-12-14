/** Maximum length of a single voice message; longer recordings continue in a new message. */
export const VOICE_MAX_SECONDS = 60;
export const VOICE_MAX_MS = VOICE_MAX_SECONDS * 1000;
export const VOICE_CONTENT_TYPES = ['audio/mp4', 'audio/webm'] as const;

export type VoiceMimeType = (typeof VOICE_CONTENT_TYPES)[number];

export interface VoiceClip {
  uri: string;
  durationSeconds: number;
  mimeType: VoiceMimeType;
}

/** Returns true when the active clip has reached the 60-second limit and must roll over. */
export function shouldRollOver(elapsedMs: number): boolean {
  return Number.isFinite(elapsedMs) && elapsedMs >= VOICE_MAX_MS;
}

/** Converts elapsed milliseconds into whole seconds clamped to 1..60. */
export function toDurationSeconds(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 1;
  return Math.min(VOICE_MAX_SECONDS, Math.max(1, Math.ceil(elapsedMs / 1000)));
}

/** Formats a duration in seconds as M:SS (e.g. 7 -> "0:07", 60 -> "1:00"). */
export function formatVoiceDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Normalizes dB metering (-60..0) into a visual bar height fraction in [0.08, 1]. */
export function meteringToLevel(db?: number): number {
  if (db === undefined || !Number.isFinite(db) || db <= -60) return 0.08;
  if (db >= 0) return 1;
  return 0.08 + ((db + 60) / 60) * 0.92;
}

/** Generates a deterministic pseudo-random waveform in [0.25, 1] from a message ID seed. */
export function voiceWaveform(seed: string, bars = 28): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const result: number[] = [];
  for (let i = 0; i < bars; i++) {
    hash ^= i + 0x9e3779b9;
    hash = Math.imul(hash, 16777619);
    const normalized = (hash >>> 0) / 0xffffffff;
    result.push(0.25 + normalized * 0.75);
  }
  return result;
}

/** Prefers MP4/AAC on web when supported for cross-platform (iOS) playback compatibility. */
export function preferredWebMimeType(isSupported: (mimeType: string) => boolean): VoiceMimeType {
  return isSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
}

/** Maps a supported voice MIME type to its upload filename. */
export function voiceFileName(mimeType: VoiceMimeType): string {
  return mimeType === 'audio/mp4' ? 'voice.m4a' : 'voice.webm';
}
