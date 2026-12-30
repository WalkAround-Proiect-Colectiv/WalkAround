import type { Ref } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection, Point } from 'geojson';
import type { MapPoi, MapZone } from './poi';
import type { EventPinsFeatureCollection } from '../events/mapPins';
import type { PoiFilter } from './filters';

export type CameraPosition = { center: [number, number]; zoom: number };
export type UserLocation = { coordinates: [longitude: number, latitude: number]; accuracy: number; heading?: number | null; } | null;
export type ScreenPoint = { x: number; y: number };
export type MapHandle = {
  fitCoverage(): void;
  goTo(position: CameraPosition): void;
  zoomBy(delta: number): void;
  resetNorth(): void;
  startNavigation: (center: [number, number], bearing: number) => void;
};
export type MapCanvasProps = {
  ref?: Ref<MapHandle>;
  style: StyleSpecification;
  poiFilter?: PoiFilter;
  userLocation?: UserLocation;
  searchedLocation?: [longitude: number, latitude: number] | null;
  zoomLevel?: number;
  dangerousZonesData?: FeatureCollection;
  routeData?: Feature | FeatureCollection | null;
  routePointsData?: FeatureCollection | null;
  eventPinsData?: EventPinsFeatureCollection | null;
  policePinsData?: FeatureCollection<Point> | null;
  selectedEventPinId?: string | null;
  selectedEventPinCoordinates?: [longitude: number, latitude: number] | null;
  onEventPinPress?(pinId: string): void;
  onSelectedPinScreenPoint?(point: ScreenPoint | null): void;
  onReady(): void;
  onError(): void;
  onMove(position: CameraPosition): void;
  onPoiSelect(
    poi: MapPoi | null,
    coordinates?: [longitude: number, latitude: number],
    candidates?: MapPoi[],
  ): void;
  onPress?(zone: MapZone | null, coordinates?: [number, number]): void;
  onCoordinateSelect?(coordinates: [longitude: number, latitude: number]): void;
  /** Pitches the camera and, on web, enables terrain relief and sky. */
  tilt3d?: boolean;
  /** 0..1 reveals the route progressively on web; null shows the whole route. */
  routeProgress?: number | null;
};
