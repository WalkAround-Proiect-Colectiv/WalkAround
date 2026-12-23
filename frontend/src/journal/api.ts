import type { SavedTripPlan } from '../tripplan/api/tripPlanning';

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DAY_VIDEO_BYTES = 20 * 1024 * 1024;
export const MAX_DAY_VOICE_BYTES = 2 * 1024 * 1024;
export const MAX_DAY_VOICE_SECONDS = 60;

export type JournalTrip = {
  id: string;
  title: string;
  description: string;
  destinationCity: string;
  countryCode: string;
  countryName: string;
  startDate: string;
  endDate: string;
  sourcePlanId: string | null;
  createdAt: string;
  updatedAt: string;
  coverImageUrl?: string | null;
  coverThumbnailUrl?: string | null;
};

export type JournalLocation = {
  name: string;
  detail: string;
  latitude: number;
  longitude: number;
};

export type VisitedCity = { tripId: string; dayId: string | null; city: string; countryCode: string;
  latitude: number | null; longitude: number | null; thumbnailUrl: string | null };

export type WishListCity = { id: string; city: string; countryCode: string;
  latitude: number; longitude: number; createdAt: string };

export type JournalStatistics = {
  countriesVisited: number;
  citiesVisited: number;
  targetCities: number;
};

export type JournalDay = {
  id: string;
  tripId: string;
  title: string;
  description: string | null;
  occurredAt: string;
  locationName: string | null;
  locationDetail: string | null;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
  coverImageUrl: string | null;
  coverThumbnailUrl: string | null;
  media: JournalDayMedia[];
  tags: string[];
};

export type JournalDayMedia = {
  id: string;
  kind: 'IMAGE' | 'VIDEO' | 'VOICE';
  url: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  contentType: string | null;
  sizeBytes: number | null;
};

export type JournalVoiceClip = {
  uri: string;
  durationSeconds: number;
  mimeType: 'audio/mp4' | 'audio/webm';
};

export type JournalDayInput = {
  requestId: string;
  title: string;
  description: string;
  occurredAt?: string | null;
  locationName?: string | null;
  locationDetail?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  tags?: string[];
};

export type CoverImageAsset = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  file?: File | Blob | null;
};

export type TripInput = {
  title: string;
  description: string;
  destinationCity: string;
  countryCode: string;
  startDate: string;
  endDate: string | null;
  sourcePlanId: string | null;
  startMode: 'PLANNED' | 'CUSTOM' | null;
  keepNights: boolean | null;
};

export type JournalNote = {
  id: string;
  tripId: string;
  title: string | null;
  content: string | null;
  createdAt: string;
  updatedAt: string;
};

export type JournalNoteInput = {
  requestId?: string | null;
  title: string | null;
  content: string | null;
};

export type Page<Item> = { items: Item[]; nextPage: number | null };
type Sender = <Result>(path: string, options?: RequestInit,
                        responseType?: 'json' | 'blob', timeoutMs?: number) => Promise<Result>;

export function isSafeImageUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https:\/\/[^\s]+$/.test(url);
}

export function buildCoverFormData(asset: CoverImageAsset): FormData {
  if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_COVER_IMAGE_BYTES) {
    throw { status: 413, detail: 'The selected cover image is too large. Choose one under 5 MB.' };
  }
  const body = new FormData();
  const isWeb = typeof document !== 'undefined';
  if (isWeb) {
    if (!asset.file) {
      throw { status: 400, detail: 'Could not read the selected cover image. Please choose it again.' };
    }
    body.append('file', asset.file, asset.fileName ?? 'cover.jpg');
  } else {
    body.append('file', {
      uri: asset.uri,
      name: asset.fileName ?? 'cover.jpg',
      type: asset.mimeType ?? 'image/jpeg',
    } as unknown as Blob);
  }
  return body;
}

export function buildDayMediaFormData(asset: CoverImageAsset, mediaId: string,
                                      kind: 'IMAGE' | 'VIDEO'): FormData {
  const size = asset.file?.size ?? asset.fileSize;
  const limit = kind === 'VIDEO' ? MAX_DAY_VIDEO_BYTES : MAX_COVER_IMAGE_BYTES;
  if (typeof size === 'number' && size > limit) {
    throw { status: 413, detail: kind === 'VIDEO' ? 'Choose a video under 20 MB.' : 'Choose an image under 5 MB.' };
  }
  const mimeType = asset.file?.type || asset.mimeType;
  if (mimeType && (kind === 'VIDEO' ? mimeType !== 'video/mp4'
    : mimeType !== 'image/jpeg' && mimeType !== 'image/png')) {
    throw { status: 400, detail: kind === 'VIDEO' ? 'Choose an MP4 video.' : 'Choose a JPEG or PNG image.' };
  }
  const body = new FormData();
  body.append('mediaId', mediaId);
  body.append('kind', kind);
  if (typeof document !== 'undefined') {
    if (!asset.file) throw { status: 400, detail: 'Could not read the selected media. Choose it again.' };
    body.append('file', asset.file, asset.fileName ?? (kind === 'VIDEO' ? 'story.mp4' : 'story.jpg'));
  } else {
    body.append('file', {
      uri: asset.uri,
      name: asset.fileName ?? (kind === 'VIDEO' ? 'story.mp4' : 'story.jpg'),
      type: mimeType ?? (kind === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
    } as unknown as Blob);
  }
  return body;
}

export async function buildDayVoiceFormData(clip: JournalVoiceClip, mediaId: string): Promise<FormData> {
  if (!Number.isInteger(clip.durationSeconds) || clip.durationSeconds < 1
    || clip.durationSeconds > MAX_DAY_VOICE_SECONDS) {
    throw { status: 400, detail: 'Record a voice clip of up to 60 seconds.' };
  }
  const body = new FormData();
  body.append('mediaId', mediaId);
  body.append('kind', 'VOICE');
  body.append('durationSeconds', String(clip.durationSeconds));
  const name = clip.mimeType === 'audio/mp4' ? 'voice.m4a' : 'voice.webm';
  if (typeof document !== 'undefined') {
    const response = await fetch(clip.uri);
    const file = await response.blob();
    if (file.size > MAX_DAY_VOICE_BYTES) {
      throw { status: 413, detail: 'Choose a voice clip under 2 MB.' };
    }
    body.append('file', file, name);
  } else {
    body.append('file', { uri: clip.uri, name, type: clip.mimeType } as unknown as Blob);
  }
  return body;
}

export function createJournalApi(send: Sender) {
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return {
    settings: () => send<{ today: string; timeZone: string }>('/api/journal/trips/settings'),
    visitedCities: () => send<VisitedCity[]>('/api/journal/trips/visited-cities'),
    statistics: () => send<JournalStatistics>('/api/journal/statistics'),
    wishListCities: () => send<WishListCity[]>('/api/journal/wish-list/cities'),
    addWishListCity: (city: string, countryCode: string) =>
      send<WishListCity>('/api/journal/wish-list/cities', json('POST', { city, countryCode })),
    removeWishListCity: (id: string) =>
      send<void>(`/api/journal/wish-list/cities/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    list: (page = 0, query?: string) => {
      const trimmed = query?.trim();
      const params = new URLSearchParams({ page: String(page) });
      if (trimmed) params.set('query', trimmed);
      return send<Page<JournalTrip>>(`/api/journal/trips?${params.toString()}`);
    },
    get: (id: string) => send<JournalTrip>(`/api/journal/trips/${encodeURIComponent(id)}`),
    days: (tripId: string) => send<JournalDay[]>(`/api/journal/trips/${encodeURIComponent(tripId)}/days`),
    createDay: (tripId: string, input: JournalDayInput) =>
      send<JournalDay>(`/api/journal/trips/${encodeURIComponent(tripId)}/days`, json('POST', input)),
    updateDay: (tripId: string, dayId: string, input: JournalDayInput) =>
      send<JournalDay>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}`,
        json('PUT', { ...input, requestId: dayId })),
    removeDay: (tripId: string, dayId: string) =>
      send<void>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}`, {
        method: 'DELETE',
      }),
    uploadDayCover: (tripId: string, dayId: string, asset: CoverImageAsset) =>
      send<JournalDay>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/cover-image`, {
        method: 'POST',
        body: buildCoverFormData(asset),
      }),
    removeDayCover: (tripId: string, dayId: string) =>
      send<JournalDay>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/cover-image`, {
        method: 'DELETE',
      }),
    uploadDayMedia: (tripId: string, dayId: string, mediaId: string,
                     kind: 'IMAGE' | 'VIDEO', asset: CoverImageAsset) =>
      send<JournalDayMedia>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/media`, {
        method: 'POST', body: buildDayMediaFormData(asset, mediaId, kind),
      }, 'json', 90_000),
    uploadDayVoice: async (tripId: string, dayId: string, mediaId: string, clip: JournalVoiceClip) =>
      send<JournalDayMedia>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/media`, {
        method: 'POST', body: await buildDayVoiceFormData(clip, mediaId),
      }, 'json', 90_000),
    getDayMedia: (tripId: string, dayId: string, mediaId: string) =>
      send<JournalDayMedia>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/media/${encodeURIComponent(mediaId)}`),
    removeDayMedia: (tripId: string, dayId: string, mediaId: string) =>
      send<void>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/media/${encodeURIComponent(mediaId)}`, {
        method: 'DELETE',
      }),
    locations: (tripId: string, query: string) =>
      send<JournalLocation[]>(`/api/journal/trips/${encodeURIComponent(tripId)}/locations?q=${encodeURIComponent(query)}`),
    plans: (page = 0) => send<Page<SavedTripPlan>>(`/api/trip-plans?page=${page}`),
    create: (input: TripInput, requestId: string) =>
      send<JournalTrip>('/api/journal/trips', json('POST', { ...input, requestId })),
    update: (id: string, input: TripInput) =>
      send<JournalTrip>(`/api/journal/trips/${encodeURIComponent(id)}`, json('PUT', { ...input, requestId: id })),
    uploadCoverImage: (id: string, asset: CoverImageAsset) =>
      send<JournalTrip>(`/api/journal/trips/${encodeURIComponent(id)}/cover-image`, {
        method: 'POST',
        body: buildCoverFormData(asset),
      }),
    removeCoverImage: (id: string) =>
      send<JournalTrip>(`/api/journal/trips/${encodeURIComponent(id)}/cover-image`, {
        method: 'DELETE',
      }),
    remove: (id: string) => send<void>(`/api/journal/trips/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    notes: (tripId: string) =>
      send<JournalNote[]>(`/api/journal/trips/${encodeURIComponent(tripId)}/notes`),
    createNote: (tripId: string, input: JournalNoteInput) =>
      send<JournalNote>(`/api/journal/trips/${encodeURIComponent(tripId)}/notes`, json('POST', input)),
    updateNote: (tripId: string, noteId: string, input: JournalNoteInput) =>
      send<JournalNote>(
        `/api/journal/trips/${encodeURIComponent(tripId)}/notes/${encodeURIComponent(noteId)}`,
        json('PUT', { ...input, requestId: noteId }),
      ),
    deleteNote: (tripId: string, noteId: string) =>
      send<void>(`/api/journal/trips/${encodeURIComponent(tripId)}/notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
      }),
  };
}

export function journalError(error: unknown): string {
  const problem = error as { status?: number; detail?: string } | null;
  if (problem?.status === 401) return 'Please sign in again to open your private journal.';
  if (problem?.status === 404) return 'This journal trip, day, or note is no longer available.';
  if (problem?.status === 413) return problem.detail || 'The selected cover image is too large. Choose one under 5 MB.';
  if (problem?.status === 400 || problem?.status === 409) return problem.detail || 'Check the trip fields and dates, then try again.';
  if (problem?.status === 503 && problem.detail) return problem.detail;
  return 'Your journal is unavailable right now. Please try again.';
}
