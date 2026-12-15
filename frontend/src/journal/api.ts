import type { SavedTripPlan } from '../tripplan/api/tripPlanning';

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024;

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
type Sender = <Result>(path: string, options?: RequestInit) => Promise<Result>;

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

export function createJournalApi(send: Sender) {
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return {
    settings: () => send<{ today: string; timeZone: string }>('/api/journal/trips/settings'),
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
    uploadDayCover: (tripId: string, dayId: string, asset: CoverImageAsset) =>
      send<JournalDay>(`/api/journal/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/cover-image`, {
        method: 'POST',
        body: buildCoverFormData(asset),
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
