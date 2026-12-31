import type { JournalPlace } from './api';

/** The map covers only Romania, so places can be added only to trips there. */
export const PLACES_COUNTRY = 'RO';
export const MIN_SEARCH_LENGTH = 2;

const LABELS: Record<string, string> = {
  arts_centre: 'Arts centre',
  attraction: 'Tourist attraction',
  cafe: 'Coffee shop',
  confectionery: 'Sweet shop',
  pastry: 'Pastry shop',
  place_of_worship: 'Place of worship',
};

/** A readable label for an OpenStreetMap type: `fast_food` becomes `Fast food`. */
export function placeTypeLabel(type: string): string {
  if (LABELS[type]) return LABELS[type];
  const words = type.replace(/_/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Place';
}

/** One line under a place name: type, then address when known. */
export function placeSummary(place: { type: string; address: string | null }): string {
  return [placeTypeLabel(place.type), place.address].filter(Boolean).join(' · ');
}

/** What the map needs to open this place's own panel. */
export function mapTarget(place: JournalPlace) {
  return { lat: place.latitude, lng: place.longitude, title: place.name, desc: placeSummary(place), poiId: place.poiId };
}
