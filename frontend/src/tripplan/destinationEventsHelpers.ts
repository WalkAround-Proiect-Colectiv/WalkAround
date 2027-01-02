import type { RecommendationStrategy } from '../events/api/events';
import type { CitySuggestion } from './api/tripPlanning';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function computeTripEventDateRange(
  fromDate: string,
  untilDate: string,
  checkInDate?: string,
  nights?: string,
): { from?: string; until?: string } {
  const parsedNights =
    nights && /^\d+$/.test(nights.trim()) ? Number(nights.trim()) : 0;
  const stayNights = parsedNights >= 1 && parsedNights <= 365 ? parsedNights : 0;

  const validCheckIn = checkInDate && ISO_DATE_RE.test(checkInDate) ? checkInDate : undefined;
  const validFrom = ISO_DATE_RE.test(fromDate) ? fromDate : undefined;
  const validUntil = ISO_DATE_RE.test(untilDate) ? untilDate : undefined;

  if (validFrom) {
    const lastDeparture = validUntil && validUntil >= validFrom ? validUntil : undefined;
    const until =
      stayNights > 0
        ? addDaysIso(lastDeparture ?? validFrom, stayNights)
        : lastDeparture;
    return { from: validFrom, until };
  }

  if (validCheckIn) {
    const checkOut = stayNights > 0 ? addDaysIso(validCheckIn, stayNights) : undefined;
    const until =
      validUntil && checkOut
        ? (validUntil > checkOut ? validUntil : checkOut)
        : (checkOut ?? validUntil);
    return until && until >= validCheckIn
      ? { from: validCheckIn, until }
      : { from: validCheckIn };
  }

  return validUntil ? { until: validUntil } : {};
}

function normalizeCityName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export async function resolveDestinationCoordinates(
  city: CitySuggestion,
  lookupCities: (query: string) => Promise<CitySuggestion[]>,
): Promise<{ latitude: number; longitude: number } | null> {
  if (city.latitude != null && city.longitude != null) {
    return { latitude: city.latitude, longitude: city.longitude };
  }
  const query = (city.lookupName || city.name).trim();
  if (!query) {
    return null;
  }
  const suggestions = await lookupCities(query);
  const country = city.countryCode.trim().toLowerCase();
  const targets = new Set(
    [city.name, city.lookupName].map(normalizeCityName).filter(Boolean),
  );
  const sameCountry = suggestions.filter(
    (item) =>
      item.latitude != null &&
      item.longitude != null &&
      item.countryCode.trim().toLowerCase() === country,
  );
  const match =
    sameCountry.find(
      (item) =>
        targets.has(normalizeCityName(item.name)) ||
        targets.has(normalizeCityName(item.lookupName)),
    ) ?? sameCountry[0];
  if (!match || match.latitude == null || match.longitude == null) {
    return null;
  }
  return { latitude: match.latitude, longitude: match.longitude };
}

export function formatStrategyLabel(strategy: RecommendationStrategy): string {
  return strategy === 'AI' ? 'Personalized' : 'Based on your preferences';
}
