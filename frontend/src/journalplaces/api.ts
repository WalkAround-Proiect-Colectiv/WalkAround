/** A search result that exists on the application map. */
export type PlaceSuggestion = {
  poiId: string;
  name: string;
  /** OpenStreetMap value, for example `museum` or `fast_food`. */
  type: string;
  address: string | null;
  latitude: number;
  longitude: number;
};

/** A place saved in a journal trip. */
export type JournalPlace = PlaceSuggestion & { id: string; createdAt: string };

type Sender = <Result>(path: string, options?: RequestInit) => Promise<Result>;

export function createJournalPlacesApi(send: Sender) {
  const base = (tripId: string) => `/api/journal/trips/${encodeURIComponent(tripId)}/places`;
  return {
    list: (tripId: string) => send<JournalPlace[]>(base(tripId)),
    search: (tripId: string, query: string, signal?: AbortSignal) =>
      send<PlaceSuggestion[]>(`${base(tripId)}/search?q=${encodeURIComponent(query)}`, { signal }),
    add: (tripId: string, place: PlaceSuggestion) => send<JournalPlace>(base(tripId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ poiId: place.poiId, address: place.address }),
    }),
    remove: (tripId: string, placeId: string) =>
      send<void>(`${base(tripId)}/${encodeURIComponent(placeId)}`, { method: 'DELETE' }),
  };
}

export function placesError(error: unknown): string {
  const problem = error as { status?: number; detail?: string } | null;
  if (problem?.status === 401) return 'Please sign in again to see your places.';
  if (problem?.status && [400, 404, 409, 503].includes(problem.status) && problem.detail) return problem.detail;
  return 'Your places are unavailable right now. Please try again.';
}
