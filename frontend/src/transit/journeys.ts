import { getResolution, latLngToCell } from 'h3-js';
import type { Feature, FeatureCollection } from 'geojson';
import type { TransitJourney, TransitLeg, TransitMode } from './types';

export const TRANSIT_MODES: { mode: TransitMode; label: string }[] = [
  { mode: 'BUS', label: 'Bus' },
  { mode: 'TRAM', label: 'Tram' },
  { mode: 'SUBWAY', label: 'Metro' },
  { mode: 'TRAIN', label: 'Train' },
];

const WALK_COLOR = '#758091';
const MODE_COLORS: Record<TransitMode, string> = { BUS: '#0065EB', TRAM: '#d97706', SUBWAY: '#9333ea', TRAIN: '#0f766e' };
const SAMPLE_METERS = 10;

/** Encoded polyline to GeoJSON [lng, lat] pairs. */
export function decodeGeometry(encoded: string, precision: number): [number, number][] {
  const factor = 10 ** precision;
  const coordinates: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    lat += next();
    lng += next();
    coordinates.push([lng / factor, lat / factor]);
  }
  return coordinates;
}

export function legColor(leg: Pick<TransitLeg, 'mode' | 'color'>): string {
  return leg.mode ? leg.color ?? MODE_COLORS[leg.mode] : WALK_COLOR;
}

/** Map features of a journey, one line per leg, colored by line; walking is grey. */
export function journeyFeatures(journey: TransitJourney): FeatureCollection {
  const features = journey.legs
    .map((leg): Feature => ({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: decodeGeometry(leg.geometry, leg.geometryPrecision) },
      properties: { color: legColor(leg) },
    }))
    .filter(feature => feature.geometry.type === 'LineString' && feature.geometry.coordinates.length > 1);
  return { type: 'FeatureCollection', features };
}

/** True when a walking part enters one of the reported danger-zone cells. */
export function walksThroughDanger(journey: TransitJourney, zoneCells: string[]): boolean {
  if (zoneCells.length === 0) return false;
  const cells = new Set(zoneCells);
  const resolutions = [...new Set(zoneCells.map(getResolution))];
  const dangerous = (lng: number, lat: number) =>
    resolutions.some(resolution => cells.has(latLngToCell(lat, lng, resolution)));

  return journey.legs.filter(leg => !leg.mode).some(leg => {
    const path = decodeGeometry(leg.geometry, leg.geometryPrecision);
    if (path.some(([lng, lat]) => dangerous(lng, lat))) return true;
    for (let i = 1; i < path.length; i++) {
      const [lngA, latA] = path[i - 1];
      const [lngB, latB] = path[i];
      const meters = Math.hypot((latB - latA) * 111200, (lngB - lngA) * 111200 * Math.cos(latA * Math.PI / 180));
      const steps = Math.ceil(meters / SAMPLE_METERS);
      for (let s = 1; s < steps; s++) {
        if (dangerous(lngA + (lngB - lngA) * s / steps, latA + (latB - latA) * s / steps)) return true;
      }
    }
    return false;
  });
}

/** Times are always shown in Romanian time, whatever the device's zone. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' });
}

export function minutes(seconds: number): string {
  const total = Math.max(1, Math.round(seconds / 60));
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)} h ${total % 60} min`;
}

export function modeLabel(mode: TransitMode): string {
  return TRANSIT_MODES.find(item => item.mode === mode)!.label;
}

/** Short description of a ride, e.g. "Tram 101". */
export function lineLabel(leg: TransitLeg): string {
  return leg.mode ? [modeLabel(leg.mode), leg.line].filter(Boolean).join(' ') : 'Walk';
}

export function legText(leg: TransitLeg): string {
  if (!leg.mode) return `Walk ${minutes(leg.durationSeconds)} to ${leg.toName ?? 'your destination'}`;
  const stops = `${leg.stopCount} ${leg.stopCount === 1 ? 'stop' : 'stops'}`;
  return `${lineLabel(leg)}${leg.headsign ? ` towards ${leg.headsign}` : ''}: `
    + `${clockTime(leg.departure)} ${leg.fromName ?? ''} → ${clockTime(leg.arrival)} ${leg.toName ?? ''} (${stops})`;
}

export function journeySummary(journey: TransitJourney): string {
  return journey.legs.filter(leg => leg.mode).map(lineLabel).join(' → ');
}

/** Operators of a journey, each once. */
export function operators(journey: TransitJourney): { name: string; url: string | null }[] {
  const byName = new Map<string, string | null>();
  journey.legs.forEach(leg => {
    if (leg.mode && leg.operatorName && !byName.has(leg.operatorName)) byName.set(leg.operatorName, leg.operatorUrl);
  });
  return [...byName].map(([name, url]) => ({ name, url }));
}

/** Identifies a search, so that results are shown only for the points and vehicles they were found for. */
export function searchKey(start: { lat: number; lng: number } | null, end: { lat: number; lng: number } | null,
                          modes: TransitMode[]): string | null {
  if (!start || !end || modes.length === 0) return null;
  return [start.lat, start.lng, end.lat, end.lng, ...[...modes].sort()].join('|');
}
