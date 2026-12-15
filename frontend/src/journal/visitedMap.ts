import countries from '../../assets/europe-countries-50m.json';
import type { VisitedCity } from './api';
import { cityPoints } from '../map/cityPoints';

export const EUROPE_CENTER: [number, number] = [14, 53];

/** Shared visit-count palette: three greens, three blues, then three purples. */
export const VISIT_COLOR_EXPRESSION = ['step', ['get', 'visits'],
  '#E7EDF0',
  1, '#B5E5AD', 2, '#69C985', 3, '#24875A',
  4, '#B3DAFF', 5, '#5AA7EA', 6, '#216DB5',
  7, '#D2BAF5', 8, '#9870DD', 9, '#653B9B',
];

export const MAIN_VISIT_OPACITY_EXPRESSION = ['case', ['>', ['get', 'visits'], 0], 0.78, 0];

export function countryData(places: VisitedCity[]) {
  const counts = new Map<string, Set<string>>();
  for (const place of places) {
    const code = place.countryCode.toUpperCase();
    if (!counts.has(code)) counts.set(code, new Set());
    counts.get(code)!.add(place.city.trim().toLocaleLowerCase());
  }
  return {
    type: 'FeatureCollection' as const,
    features: countries.features.map(country => ({ ...country, properties: {
      ...country.properties, visits: counts.get(country.properties.code)?.size ?? 0,
    } })),
  };
}

/** The detailed main map keeps Romania's basemap visible even when it has visits. */
export function mainMapCountryData(places: VisitedCity[]) {
  const data = countryData(places);
  return { ...data, features: data.features.map(country => country.properties.code === 'RO'
    ? { ...country, properties: { ...country.properties, visits: 0 } }
    : country) };
}

export function atlasStyle(places: VisitedCity[]) {
  return {
    version: 8 as const,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      countries: { type: 'geojson' as const, data: countryData(places) },
      cities: { type: 'vector' as const, url: 'https://tiles.openfreemap.org/planet' },
      'city-points': { type: 'geojson' as const, data: cityPoints },
    },
    layers: [
      { id: 'background', type: 'background' as const, paint: { 'background-color': '#c9e8f4' } },
      { id: 'countries', type: 'fill' as const, source: 'countries', paint: {
        'fill-color': VISIT_COLOR_EXPRESSION,
      } },
      { id: 'borders', type: 'line' as const, source: 'countries', paint: { 'line-color': '#7396a5', 'line-width': 1 } },
      { id: 'city-points', type: 'circle' as const, source: 'city-points', minzoom: 4, paint: {
        'circle-radius': 4, 'circle-color': '#365f77', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
      } },
      { id: 'country-names', type: 'symbol' as const, source: 'cities', 'source-layer': 'place',
        filter: ['==', ['get', 'class'], 'country'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'], 'text-size': 14 }, paint: { 'text-color': '#244457', 'text-halo-color': '#fff', 'text-halo-width': 1 } },
      { id: 'city-names', type: 'symbol' as const, source: 'city-points', minzoom: 5,
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12,
          'text-offset': [0, 1.1], 'text-anchor': 'top' },
        paint: { 'text-color': '#486273', 'text-halo-color': '#fff', 'text-halo-width': 1 } },
    ],
  };
}
