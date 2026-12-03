import { useMemo, useRef, useState } from 'react';
import { findTransitRoutes } from './api';
import { journeyFeatures, searchKey, TRANSIT_MODES, walksThroughDanger } from './journeys';
import type { TransitMode, TransitPoint, TransitRoutes } from './types';

type SearchState = { key: string; loading: boolean; routes: TransitRoutes | null; error: string | null; selected: number };

/** Searches run only when `search` is called. Results of other points or vehicles are never shown. */
export function useTransitRoutes(start: TransitPoint | null, end: TransitPoint | null, dangerCells: string[]) {
  const [modes, setModes] = useState<TransitMode[]>(() => TRANSIT_MODES.map(item => item.mode));
  const [state, setState] = useState<SearchState | null>(null);
  const request = useRef(0);

  const key = searchKey(start, end, modes);
  const current = key !== null && state?.key === key ? state : null;
  const journeys = current?.routes?.journeys;
  const selected = current?.selected ?? 0;
  const journey = journeys?.[selected] ?? null;

  const routeData = useMemo(() => (journey ? journeyFeatures(journey) : null), [journey]);
  const dangerWarning = useMemo(() => journey !== null && walksThroughDanger(journey, dangerCells), [journey, dangerCells]);

  async function search() {
    if (!start || !end || key === null || current?.loading) return;
    const id = ++request.current;
    const finish = (result: Partial<SearchState>) => {
      if (id === request.current) setState({ key, loading: false, routes: null, error: null, selected: 0, ...result });
    };
    setState({ key, loading: true, routes: null, error: null, selected: 0 });
    try {
      finish({ routes: await findTransitRoutes(start, end, modes) });
    } catch (error) {
      finish({ error: error instanceof Error ? error.message : 'Public transport is unavailable right now.' });
    }
  }

  function toggleMode(mode: TransitMode) {
    setModes(list => (list.includes(mode) ? list.filter(item => item !== mode) : [...list, mode]));
  }

  function select(index: number) {
    setState(value => (value ? { ...value, selected: index } : value));
  }

  return {
    modes, toggleMode, search, select, selected, routeData, dangerWarning,
    canSearch: key !== null,
    loading: current?.loading ?? false,
    error: current?.error ?? null,
    routes: current?.routes ?? null,
  };
}

export type TransitRoutesState = ReturnType<typeof useTransitRoutes>;
