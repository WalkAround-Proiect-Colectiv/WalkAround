import type { RecommendationStrategy } from '../events/api/events';
import type { CitySuggestion } from './api/tripPlanning';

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
  const match = suggestions.find(
    (item) =>
      item.latitude != null &&
      item.longitude != null &&
      item.countryCode.trim().toLowerCase() === country,
  );
  if (!match || match.latitude == null || match.longitude == null) {
    return null;
  }
  return { latitude: match.latitude, longitude: match.longitude };
}

export function formatStrategyLabel(strategy: RecommendationStrategy): string {
  return strategy === 'AI' ? 'Personalized' : 'Based on your preferences';
}
