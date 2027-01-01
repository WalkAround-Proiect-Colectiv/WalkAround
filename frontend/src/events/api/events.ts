import { environment } from '../../config/environment';
import { ApiError } from '../../login/api/http';
import { authenticatedFetch } from '../../login/api/session';

export type TicketLinkKind = 'TICKETS' | 'INFO';

export interface TicketLink {
  source: string | null;
  url: string;
  kind?: TicketLinkKind;
}

export interface Venue {
  name: string | null;
  rating: number | null;
  reviewCount: number | null;
  url: string | null;
}

export interface UpcomingEvent {
  eventType?: 'CULTURAL' | 'SPORTS' | 'OTHER';
  key: string;
  localityKey: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  whenText: string | null;
  venueName: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  thumbnailUrl: string | null;
  tickets: TicketLink[];
  interested: boolean;
}

export type RecommendationStrategy = 'AI' | 'RULES';

export interface RecommendedEvent extends UpcomingEvent {
  reason: string;
}

export interface EventRecommendationsResponse {
  locality: Locality | null;
  items: RecommendedEvent[];
  strategy: RecommendationStrategy;
  fetchedAt: string | null;
  stale: boolean;
  attribution: string;
}

export interface EventRecommendationsOptions {
  from?: string;
  until?: string;
  limit?: number;
  signal?: AbortSignal;
}

export interface Locality {
  key: string;
  name: string;
  county: string | null;
}

export interface NearbyEvents {
  locality: Locality | null;
  events: UpcomingEvent[];
  fetchedAt: string | null;
  stale: boolean;
  attribution: string;
}

export interface EventInterest {
  eventKey: string;
  localityKey: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  whenText: string | null;
  venueName: string | null;
  address: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  ticketSource: string | null;
  ticketUrl: string | null;
}

export interface EventDetailsItem {
  key: string;
  localityKey: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  whenText: string | null;
  past: boolean;
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  venue: Venue | null;
  imageUrl: string | null;
  eventUrl: string | null;
  mapUrl: string | null;
  ticketLinks: TicketLink[];
}

export interface InterestState {
  calendarActivityId: string | null;
  calendarStartsAt: string | null;
}

export type EnrichmentStatus = 'COMPLETE' | 'BASIC' | 'UNAVAILABLE';

export interface EventDetailsResponse {
  event: EventDetailsItem;
  interest: InterestState | null;
  enrichment: EnrichmentStatus;
  attribution: string;
}

export type EventDetails = EventDetailsResponse;

export class EventsApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'EventsApiError';
    this.status = status;
  }
}

// The first request for a town can wait on two provider searches, so allow more than the sign-in timeout.
const TIMEOUT_MS = 60_000;
const RECOMMENDATIONS_TIMEOUT_MS = 120_000;

function createAbortError(): Error {
  const error = new Error('The request was aborted.');
  error.name = 'AbortError';
  return error;
}

async function send<T>(path: string, init: RequestInit = {}, timeoutMs = TIMEOUT_MS): Promise<T> {
  if (!environment.apiBaseUrl) throw new Error('Events are not configured yet.');

  const { signal: callerSignal, ...restInit } = init;
  if (callerSignal?.aborted) {
    throw createAbortError();
  }

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await authenticatedFetch(`${environment.apiBaseUrl}${path}`, {
      ...restInit,
      signal: controller.signal,
    });
    if (response.status === 401) {
      throw new EventsApiError('Your session has expired. Please sign in again.', 401);
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null) as { detail?: string } | null;
      throw new EventsApiError(
        problem?.detail || 'The request could not be completed. Please try again.',
        response.status,
      );
    }
    return response.status === 204 ? undefined as T : await response.json() as T;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new EventsApiError('Your session has expired. Please sign in again.', 401);
    }
    if (controller.signal.aborted) {
      if (callerSignal?.aborted && !timedOut) {
        throw createAbortError();
      }
      throw new Error('The request took too long. Please try again.');
    }
    if (error instanceof TypeError) throw new Error('Could not reach WalkAround. Check your connection.');
    throw error;
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export function getNearbyEvents(latitude: number, longitude: number) {
  const query = new URLSearchParams({ lat: latitude.toFixed(5), lng: longitude.toFixed(5) });
  return send<NearbyEvents>(`/api/events/nearby?${query}`);
}

export function getEventRecommendations(
  latitude: number,
  longitude: number,
  options: EventRecommendationsOptions = {},
) {
  const query = new URLSearchParams({ lat: latitude.toFixed(5), lng: longitude.toFixed(5) });
  if (options.from) query.set('from', options.from);
  if (options.until) query.set('until', options.until);
  if (options.limit !== undefined) query.set('limit', String(options.limit));
  return send<EventRecommendationsResponse>(
    `/api/events/recommendations?${query}`,
    options.signal ? { signal: options.signal } : {},
    RECOMMENDATIONS_TIMEOUT_MS,
  );
}

export function getEventDetails(localityKey: string, eventKey: string) {
  const query = new URLSearchParams({ localityKey, eventKey });
  return send<EventDetailsResponse>(`/api/events/details?${query}`);
}

export function getInterests() {
  return send<EventInterest[]>('/api/events/interests');
}

/** Marks an event and adds it to the calendar. */
export function markInterest(localityKey: string, eventKey: string) {
  return send<EventInterest>('/api/events/interests', json('PUT', { localityKey, eventKey }));
}

export function unmarkInterest(eventKey: string) {
  return send<void>(`/api/events/interests/${encodeURIComponent(eventKey)}`, { method: 'DELETE' });
}
