import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSession } from '../login/components/SessionProvider';
import { searchCities } from '../tripplan/api/tripPlanning';
import { journalApi } from './client';
import type { VisitedCity } from './api';

const cityKey = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase().replace(/[^a-z0-9]/g, '');

export function useVisitedCities() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [places, setPlaces] = useState<VisitedCity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    void attempt;
    if (!userId) { setPlaces([]); return; }
    let active = true;
    setLoading(true);
    journalApi.visitedCities().then(async rows => {
      const cache = new Map<string, { latitude: number; longitude: number } | null>();
      const resolved: VisitedCity[] = [];
      for (const row of rows) {
        if (row.latitude !== null && row.longitude !== null) { resolved.push(row); continue; }
        const key = `${row.countryCode}:${row.city}`.toLocaleLowerCase();
        if (!cache.has(key)) {
          try {
            const matches = await searchCities(row.city);
            const match = matches.find(city => city.countryCode.toUpperCase() === row.countryCode.toUpperCase()
              && cityKey(city.name) === cityKey(row.city)
              && city.latitude !== null && city.longitude !== null);
            cache.set(key, match ? { latitude: match.latitude!, longitude: match.longitude! } : null);
          } catch { cache.set(key, null); }
        }
        const coordinates = cache.get(key);
        resolved.push(coordinates ? { ...row, ...coordinates } : row);
      }
      if (active) { setPlaces(resolved); setError(''); }
    }).catch(() => { if (active) setError('Could not load visited cities.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, attempt]));
  return { places, loading, error, retry: () => setAttempt(value => value + 1) };
}
