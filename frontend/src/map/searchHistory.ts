export type RecentLocationSearch = {
  id: string;
  query: string;
  searchedAt: string;
};

export type RecentLocationView = {
  id: string;
  name: string;
  detail: string;
  coordinates: [longitude: number, latitude: number];
  viewedAt: string;
};

export type LocationSearchHistory = {
  searches: RecentLocationSearch[];
  views: RecentLocationView[];
};

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export const EMPTY_SEARCH_HISTORY: LocationSearchHistory = { searches: [], views: [] };

function historyUrl(apiBaseUrl: string, path = '') {
  if (!apiBaseUrl) throw new Error('Search history needs EXPO_PUBLIC_API_BASE_URL');
  return `${apiBaseUrl.replace(/\/+$/, '')}/api/location-search-history${path}`;
}

function isSearch(value: unknown): value is { id: string; query: string; searchedAt: string } {
  if (!value || typeof value !== 'object') return false;
  return 'id' in value && typeof value.id === 'string'
    && 'query' in value && typeof value.query === 'string' && value.query.trim().length > 0
    && 'searchedAt' in value && typeof value.searchedAt === 'string';
}

function isView(value: unknown): value is { id: string; name: string; detail?: string; latitude: number; longitude: number; viewedAt: string } {
  if (!value || typeof value !== 'object') return false;
  return 'id' in value && typeof value.id === 'string'
    && 'name' in value && typeof value.name === 'string' && value.name.trim().length > 0
    && 'latitude' in value && typeof value.latitude === 'number' && Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90
    && 'longitude' in value && typeof value.longitude === 'number' && Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180
    && 'viewedAt' in value && typeof value.viewedAt === 'string';
}

export function parseSearchHistory(body: unknown): LocationSearchHistory {
  const searches = body && typeof body === 'object' && 'searches' in body && Array.isArray(body.searches) ? body.searches : [];
  const views = body && typeof body === 'object' && 'views' in body && Array.isArray(body.views) ? body.views : [];
  return {
    searches: searches.filter(isSearch).map(item => ({ id: item.id, query: item.query, searchedAt: item.searchedAt })),
    views: views.filter(isView).map(item => ({
      id: item.id,
      name: item.name,
      detail: typeof item.detail === 'string' ? item.detail : '',
      coordinates: [item.longitude, item.latitude] as [number, number],
      viewedAt: item.viewedAt,
    })),
  };
}

/** Returns `[longitude, latitude]` when the text is a `latitude, longitude` pair, otherwise null. */
export function parseCoordinateSearch(query: string): [longitude: number, latitude: number] | null {
  const parts = query.split(',').map(value => value.trim());
  if (parts.length !== 2 || parts.some(value => value === '')) return null;
  const [latitude, longitude] = parts.map(Number);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return [longitude, latitude];
}

export async function fetchSearchHistory(apiBaseUrl: string, fetcher: Fetcher = fetch, signal?: AbortSignal) {
  const response = await fetcher(historyUrl(apiBaseUrl), { signal });
  if (!response.ok) throw new Error('Search history unavailable');
  return parseSearchHistory(await response.json());
}

async function send(apiBaseUrl: string, fetcher: Fetcher, path: string, method: 'POST' | 'DELETE', body?: unknown) {
  const response = await fetcher(historyUrl(apiBaseUrl, path), {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Search history unavailable');
}

export function recordLocationSearch(apiBaseUrl: string, query: string, fetcher: Fetcher = fetch) {
  const text = query.trim();
  if (!text) return Promise.resolve();
  return send(apiBaseUrl, fetcher, '/searches', 'POST', { query: text });
}

export function recordLocationView(
  apiBaseUrl: string,
  place: { name: string; detail: string; coordinates: [longitude: number, latitude: number] },
  fetcher: Fetcher = fetch,
) {
  return send(apiBaseUrl, fetcher, '/views', 'POST', {
    name: place.name,
    detail: place.detail,
    latitude: place.coordinates[1],
    longitude: place.coordinates[0],
  });
}

export function clearLocationSearches(apiBaseUrl: string, fetcher: Fetcher = fetch) {
  return send(apiBaseUrl, fetcher, '/searches', 'DELETE');
}

export function clearLocationViews(apiBaseUrl: string, fetcher: Fetcher = fetch) {
  return send(apiBaseUrl, fetcher, '/views', 'DELETE');
}
