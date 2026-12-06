import { useCallback, useEffect, useRef, useState } from 'react';
import { environment } from '../config/environment';
import { authenticatedFetch } from '../login/api/session';
import {
  clearLocationSearches,
  clearLocationViews,
  EMPTY_SEARCH_HISTORY,
  fetchSearchHistory,
  recordLocationSearch,
  recordLocationView,
  type LocationSearchHistory,
} from '../map/searchHistory';

const CLOSE_DELAY_MS = 200;

/**
 * Recent searched and viewed map locations of the signed-in user, stored by the Application API.
 * Signed-out users (`userId` null) have no history and nothing is requested or recorded.
 */
export function useLocationSearchHistory(userId: string | null) {
  const [stored, setStored] = useState<{ userId: string; history: LocationSearchHistory } | null>(null);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef(0);

  const history = userId && stored?.userId === userId ? stored.history : EMPTY_SEARCH_HISTORY;

  const refresh = useCallback(() => {
    if (!userId) return;
    const requestId = ++request.current;
    fetchSearchHistory(environment.apiBaseUrl, authenticatedFetch)
      .then(result => { if (requestId === request.current) setStored({ userId, history: result }); })
      .catch(() => { /* History is optional; search keeps working without it. */ });
  }, [userId]);

  const cancelClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  useEffect(() => cancelClose, [cancelClose]);

  const show = useCallback(() => {
    cancelClose();
    setOpen(true);
    refresh();
  }, [cancelClose, refresh]);

  // Closing waits briefly so a press on a history row still lands after the search field loses focus.
  const hide = useCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  }, [cancelClose]);

  const dismiss = useCallback(() => {
    cancelClose();
    setOpen(false);
  }, [cancelClose]);

  const rememberSearch = useCallback((query: string) => {
    if (!userId) return;
    recordLocationSearch(environment.apiBaseUrl, query, authenticatedFetch).catch(() => {});
  }, [userId]);

  const rememberView = useCallback((place: { name: string; detail: string; coordinates: [number, number] }) => {
    if (!userId) return;
    recordLocationView(environment.apiBaseUrl, place, authenticatedFetch).catch(() => {});
  }, [userId]);

  const clearSearches = useCallback(() => {
    if (!userId) return;
    request.current += 1;
    setStored({ userId, history: { ...history, searches: [] } });
    clearLocationSearches(environment.apiBaseUrl, authenticatedFetch).catch(refresh);
  }, [history, refresh, userId]);

  const clearViews = useCallback(() => {
    if (!userId) return;
    request.current += 1;
    setStored({ userId, history: { ...history, views: [] } });
    clearLocationViews(environment.apiBaseUrl, authenticatedFetch).catch(refresh);
  }, [history, refresh, userId]);

  const hasEntries = history.searches.length > 0 || history.views.length > 0;

  return {
    history,
    isOpen: open && !!userId && hasEntries,
    show,
    hide,
    dismiss,
    rememberSearch,
    rememberView,
    clearSearches,
    clearViews,
  };
}
