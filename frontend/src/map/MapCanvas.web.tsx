import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from 'react';
import { Map, Marker, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import type { GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './mapCanvas.web.css';
import { EVENT_PIN_MIN_ZOOM, getPoiHitRadiusPixels, MAX_ZOOM, MIN_ZOOM, PLACES, ROMANIA_BOUNDS } from './config';
import type { MapCanvasProps, ScreenPoint } from './MapCanvas.types';
import { selectMapHit, selectMapPois } from './poi';
import { filterPoiStyle, isPoiLayer } from './filters';
import { mainMapCountryData, MAIN_VISIT_OPACITY_EXPRESSION, VISIT_COLOR_EXPRESSION } from '../journal/visitedMap';
import { isSafeImageUrl } from '../journal/api';
import { cityPoints } from './cityPoints';

const EMPTY_FEATURE_COLLECTION = {
  type: 'FeatureCollection' as const,
  features: [],
};

function createEventPinImageData(): ImageData | { width: number; height: number; data: Uint8ClampedArray } {
  const width = 56;
  const height = 72;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = 28;
      const cy = 26;
      const r = 20;
      const tipY = 67;
      const tangAngle = Math.asin(r / (tipY - cy));

      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI - tangAngle, tangAngle, false);
      ctx.lineTo(cx, tipY);
      ctx.closePath();

      ctx.fillStyle = '#8FD694';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#4C9F54';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      return ctx.getImageData(0, 0, width, height);
    }
  }
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  };
}

export default function MapCanvas({
  ref,
  style,
  poiFilter = 'all',
  userLocation = null,
  searchedLocation = null,
  zoomLevel = PLACES[0].zoom,
  dangerousZonesData,
  routeData,
  routePointsData,
  eventPinsData = null,
  policePinsData = null,
  visitedCities = [],
  onVisitedCityPress,
  selectedEventPinId = null,
  selectedEventPinCoordinates = null,
  onEventPinPress,
  onSelectedPinScreenPoint,
  onReady,
  onError,
  onMove,
  onPoiSelect,
  onPress,
  onCoordinateSelect,
}: MapCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const locationMarker = useRef<Marker | null>(null);
  const visitedMarkers = useRef<Marker[]>([]);
  const visitedPressed = useEffectEvent((place: typeof visitedCities[number]) => onVisitedCityPress?.(place));
  const locationElement = useRef<HTMLDivElement | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    if (!mapLoaded || !map.current) return;
    for (const layer of filterPoiStyle(style, poiFilter).layers) {
      if (!isPoiLayer(layer) || !map.current.getLayer(layer.id)) continue;
      map.current.setLayoutProperty(layer.id, 'visibility', layer.layout?.visibility ?? 'visible');
      map.current.setFilter(layer.id, 'filter' in layer ? layer.filter ?? null : null);
    }
  }, [style, poiFilter, mapLoaded]);

  const ready = useEffectEvent(onReady);
  const failed = useEffectEvent(onError);
  const moved = useEffectEvent(onMove);
  const selected = useEffectEvent(onPoiSelect);
  const coordinateSelected = useEffectEvent((coordinates: [number, number]) =>
    onCoordinateSelect?.(coordinates),
  );
  const pressed = useEffectEvent(
    (zone: Parameters<NonNullable<MapCanvasProps['onPress']>>[0], coords?: [number, number]) => {
      onPress?.(zone, coords);
    },
  );
  const currentZones = useEffectEvent(
    () => dangerousZonesData ?? EMPTY_FEATURE_COLLECTION,
  );
  const currentRoute = useEffectEvent(() => routeData ?? EMPTY_FEATURE_COLLECTION);
  const currentRoutePoints = useEffectEvent(
    () => routePointsData ?? EMPTY_FEATURE_COLLECTION,
  );
  const currentEventPins = useEffectEvent(
    () => eventPinsData ?? EMPTY_FEATURE_COLLECTION,
  );
  const currentPolicePins = useEffectEvent(() => policePinsData ?? EMPTY_FEATURE_COLLECTION);
  const pinPressed = useEffectEvent((pinId: string) => {
    onEventPinPress?.(pinId);
  });
  const hasPinPressHandler = useEffectEvent(() => Boolean(onEventPinPress));
  const reportPinScreenPoint = useEffectEvent((point: ScreenPoint | null) => {
    onSelectedPinScreenPoint?.(point);
  });
  const projectSelectedPin = useEffectEvent(() => {
    if (!onSelectedPinScreenPoint) {
      return;
    }
    const instance = map.current;
    if (!instance || !selectedEventPinCoordinates) {
      onSelectedPinScreenPoint(null);
      return;
    }
    const projected = instance.project(selectedEventPinCoordinates);
    if (Number.isFinite(projected.x) && Number.isFinite(projected.y)) {
      onSelectedPinScreenPoint({ x: projected.x, y: projected.y });
    } else {
      onSelectedPinScreenPoint(null);
    }
  });

  useImperativeHandle(
    ref,
    () => ({
      fitCoverage: () => {
        map.current?.fitBounds(ROMANIA_BOUNDS, {
          padding: 24,
          bearing: 0,
          pitch: 0,
          duration: 900,
        });
      },
      goTo: position => {
        map.current?.flyTo({ ...position, bearing: 0, pitch: 0, duration: 900 });
      },
      zoomBy: delta => {
        if (map.current) {
          map.current.zoomTo(
            Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, map.current.getZoom() + delta)),
          );
        }
      },
      resetNorth: () => {
        map.current?.easeTo({ bearing: 0, pitch: 0 });
      },
      startNavigation: (center, bearing) => {
        map.current?.flyTo({
          center,
          zoom: 18.5,
          pitch: 60,
          bearing: bearing,
          duration: 1200,
        });
      },
    }),
    [],
  );

  useEffect(() => {
    if (!container.current) return;
    let instance: Map;
    try {
      setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      instance = new Map({
        container: container.current,
        style,
        center: PLACES[0].center,
        bounds: ROMANIA_BOUNDS,
        fitBoundsOptions: { padding: 24 },
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        maxPitch: 0,
        attributionControl: { compact: true },
      });
    } catch {
      failed();
      return;
    }
    map.current = instance;
    instance.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    instance.on('load', () => {
      instance.addSource('journal-countries', { type: 'geojson', data: mainMapCountryData([]) as any });
      instance.addLayer({ id: 'journal-country-colors', type: 'fill', source: 'journal-countries', maxzoom: 7,
        paint: { 'fill-color': VISIT_COLOR_EXPRESSION as any,
          'fill-opacity': MAIN_VISIT_OPACITY_EXPRESSION as any } });
      instance.addLayer({ id: 'journal-country-borders', type: 'line', source: 'journal-countries', maxzoom: 8,
        paint: { 'line-color': '#3b6575', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 6, 1.8, 8, 2.4],
          'line-opacity': 0.9 } });
      instance.addSource('reference-cities', { type: 'geojson', data: cityPoints as any });
      instance.addLayer({ id: 'reference-city-points', type: 'circle', source: 'reference-cities', minzoom: 4,
        paint: { 'circle-radius': 4, 'circle-color': '#365f77', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
      instance.addLayer({ id: 'reference-city-names', type: 'symbol', source: 'reference-cities', minzoom: 5,
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12,
          'text-offset': [0, 1.1], 'text-anchor': 'top' },
        paint: { 'text-color': '#486273', 'text-halo-color': '#fff', 'text-halo-width': 1 } });
      instance.addSource('reference-country-labels', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });
      instance.addLayer({ id: 'reference-country-names', type: 'symbol', source: 'reference-country-labels',
        'source-layer': 'place', maxzoom: 7, filter: ['==', ['get', 'class'], 'country'],
        layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'], 'text-size': 14 },
        paint: { 'text-color': '#244457', 'text-halo-color': '#fff', 'text-halo-width': 1 } });
      if (!instance.hasImage('event-pin')) {
        instance.addImage('event-pin', createEventPinImageData(), { pixelRatio: 2 });
      }

      if (!instance.getSource('dangerous-zones-source')) {
        instance.addSource('dangerous-zones-source', {
          type: 'geojson',
          data: currentZones() as any,
        });
      }
      if (!instance.getLayer('dangerous-zones-layer')) {
        instance.addLayer({
          id: 'dangerous-zones-layer',
          type: 'fill',
          source: 'dangerous-zones-source',
          paint: {
            'fill-color': [
              'step',
              ['get', 'intensity'],
              '#FFF9C4',
              3,
              '#FFEB3B',
              5,
              '#FFC107',
              10,
              '#FF9800',
              15,
              '#D93838',
            ],
            'fill-opacity': 0.45,
          },
        });
      }
      if (!instance.getLayer('dangerous-zones-borders')) {
        instance.addLayer({
          id: 'dangerous-zones-borders',
          type: 'line',
          source: 'dangerous-zones-source',
          paint: {
            'line-color': '#d93838',
            'line-width': 1,
            'line-opacity': 0.6,
          },
        });
      }
      if (!instance.getSource('route-source')) {
        instance.addSource('route-source', {
          type: 'geojson',
          data: currentRoute() as any,
        });
      }
      if (!instance.getLayer('route-layer')) {
        instance.addLayer({
          id: 'route-layer',
          type: 'line',
          source: 'route-source',
          paint: { 'line-color': ['coalesce', ['get', 'color'], '#9b59b6'], 'line-width': 5 },
        });
      }
      if (!instance.getSource('route-points-source')) {
        instance.addSource('route-points-source', {
          type: 'geojson',
          data: currentRoutePoints() as any,
        });
      }
      if (!instance.getLayer('route-points-layer')) {
        instance.addLayer({
          id: 'route-points-layer',
          type: 'circle',
          source: 'route-points-source',
          layout: {
            'circle-sort-key': ['match', ['get', 'type'], 'stop', 2, 1],
          },
          paint: {
            'circle-color': [
              'match',
              ['get', 'type'],
              'start',
              '#0065EB',
              'stop',
              '#9157a2',
              'end',
              '#d93838',
              '#000',
            ],
            'circle-radius': ['match', ['get', 'type'], 'stop', 4, 6],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff',
          },
        });
      }
      if (!instance.getSource('event-pins-source')) {
        instance.addSource('event-pins-source', {
          type: 'geojson',
          data: currentEventPins() as any,
        });
      }
      if (!instance.getLayer('event-pins-layer')) {
        instance.addLayer({
          id: 'event-pins-layer',
          type: 'symbol',
          source: 'event-pins-source',
          minzoom: EVENT_PIN_MIN_ZOOM,
          layout: {
            'icon-image': 'event-pin',
            'icon-anchor': 'bottom',
            'icon-size': 0.92,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      instance.addSource('nearby-police-source', { type: 'geojson', data: currentPolicePins() });
      instance.addLayer({
        id: 'nearby-police-layer', type: 'circle', source: 'nearby-police-source',
        paint: { 'circle-radius': 9, 'circle-color': '#0065EB', 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' },
      });

      instance.on('mouseenter', 'event-pins-layer', () => {
        if (hasPinPressHandler()) {
          instance.getCanvas().style.cursor = 'pointer';
        }
      });
      instance.on('mouseleave', 'event-pins-layer', () => {
        instance.getCanvas().style.cursor = '';
      });

      ready();
      setMapLoaded(true);
      projectSelectedPin();
    });
    instance.on('error', () => failed());
    instance.on('idle', () => {
      if (instance.areTilesLoaded()) ready();
    });
    instance.on('move', () => {
      projectSelectedPin();
    });
    instance.on('moveend', () => {
      const center = instance.getCenter();
      moved({ center: [center.lng, center.lat], zoom: instance.getZoom() });
      projectSelectedPin();
    });
    instance.on('click', event => {
      if (suppressLongPressClick) {
        suppressLongPressClick = false;
        if (suppressClickTimer) {
          clearTimeout(suppressClickTimer);
          suppressClickTimer = null;
        }
        return;
      }
      const coords: [number, number] = [event.lngLat.lng, event.lngLat.lat];
      if (hasPinPressHandler() && instance.getLayer('event-pins-layer')) {
        const pinFeatures = instance.queryRenderedFeatures(
          [[event.point.x - 8, event.point.y - 8], [event.point.x + 8, event.point.y + 8]],
          { layers: ['event-pins-layer'] },
        );
        const hitPinId = pinFeatures[0]?.properties?.pinId;
        if (typeof hitPinId === 'string' && hitPinId.length > 0) {
          selected(null);
          pinPressed(hitPinId);
          return;
        }
      }

      const layers = ['nearby-police-layer', 'poi-dot', 'poi-label'].filter(id => instance.getLayer(id));
      const poiHitRadius = getPoiHitRadiusPixels(instance.getZoom(), event.lngLat.lat);
      const poiFeatures = layers.length
        ? instance.queryRenderedFeatures(
            [
              [event.point.x - poiHitRadius, event.point.y - poiHitRadius],
              [event.point.x + poiHitRadius, event.point.y + poiHitRadius],
            ],
            { layers },
          )
        : [];
      const zoneFeatures = instance.getLayer('dangerous-zones-layer')
        ? instance.queryRenderedFeatures(event.point, { layers: ['dangerous-zones-layer'] })
        : [];
      const hit = selectMapHit(poiFeatures, zoneFeatures);
      selected(hit.poi, coords, selectMapPois(poiFeatures));
      pressed(hit.zone, coords);
    });
    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    let longPressStart: { x: number; y: number } | null = null;
    let suppressLongPressClick = false;
    let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;

    const cancelLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      longPressStart = null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      cancelLongPress();
      const rect = container.current?.getBoundingClientRect();
      if (!rect) return;
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      longPressStart = point;
      longPressTimer = setTimeout(() => {
        if (!longPressStart) return;
        const point = longPressStart;
        const lngLat = instance.unproject([point.x, point.y]);
        suppressLongPressClick = true;
        const layers = ['nearby-police-layer', 'poi-dot', 'poi-label'].filter(id => instance.getLayer(id));
        const poiHitRadius = getPoiHitRadiusPixels(instance.getZoom(), lngLat.lat);
        const poiFeatures = layers.length
          ? instance.queryRenderedFeatures(
              [
                [point.x - poiHitRadius, point.y - poiHitRadius],
                [point.x + poiHitRadius, point.y + poiHitRadius],
              ],
              { layers },
            )
          : [];
        const hit = selectMapHit(poiFeatures, []);
        if (hit.poi) {
          selected(hit.poi, [lngLat.lng, lngLat.lat], selectMapPois(poiFeatures));
          pressed(null, [lngLat.lng, lngLat.lat]);
        } else {
          coordinateSelected([lngLat.lng, lngLat.lat]);
        }
        if (suppressClickTimer) clearTimeout(suppressClickTimer);
        suppressClickTimer = setTimeout(() => {
          suppressLongPressClick = false;
          suppressClickTimer = null;
        }, 500);
        cancelLongPress();
      }, 550);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!longPressStart) return;
      const rect = container.current?.getBoundingClientRect();
      if (!rect) return;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (Math.hypot(x - longPressStart.x, y - longPressStart.y) > 10) {
        cancelLongPress();
      }
    };

    const handlePointerUp = () => {
      cancelLongPress();
    };

    instance.getCanvasContainer().addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    const observer = new ResizeObserver(() => {
      instance.resize();
      projectSelectedPin();
    });
    observer.observe(container.current);
    return () => {
      cancelLongPress();
      if (suppressClickTimer) clearTimeout(suppressClickTimer);
      instance.getCanvasContainer().removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      observer.disconnect();
      locationMarker.current?.remove();
      locationMarker.current = null;
      locationElement.current = null;
      reportPinScreenPoint(null);
      instance.remove();
      map.current = null;
      setMapLoaded(false);
    };
  }, [style]);

  useEffect(() => {
    if (mapLoaded && map.current) {
      const updateSrc = (id: string, data: any) => {
        const src = map.current?.getSource(id) as GeoJSONSource | undefined;
        if (src && data) src.setData(data);
      };
      updateSrc('dangerous-zones-source', dangerousZonesData ?? EMPTY_FEATURE_COLLECTION);
      updateSrc('route-source', routeData || EMPTY_FEATURE_COLLECTION);
      updateSrc('route-points-source', routePointsData || EMPTY_FEATURE_COLLECTION);
      updateSrc('event-pins-source', eventPinsData || EMPTY_FEATURE_COLLECTION);
      updateSrc('nearby-police-source', policePinsData ?? EMPTY_FEATURE_COLLECTION);
    }
  }, [dangerousZonesData, routeData, routePointsData, eventPinsData, policePinsData, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded || !map.current || !map.current.getLayer('event-pins-layer')) {
      return;
    }
    map.current.setLayoutProperty(
      'event-pins-layer',
      'icon-size',
      selectedEventPinId
        ? ['case', ['==', ['get', 'pinId'], selectedEventPinId], 1.12, 0.92]
        : 0.92,
    );
  }, [selectedEventPinId, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded || !map.current) {
      return;
    }
    if (!selectedEventPinCoordinates) {
      reportPinScreenPoint(null);
      return;
    }
    const projected = map.current.project(selectedEventPinCoordinates);
    if (Number.isFinite(projected.x) && Number.isFinite(projected.y)) {
      reportPinScreenPoint({ x: projected.x, y: projected.y });
    } else {
      reportPinScreenPoint(null);
    }
  }, [selectedEventPinCoordinates, mapLoaded]);

  useEffect(() => {
    if (!userLocation) {
      locationMarker.current?.remove();
      locationMarker.current = null;
      locationElement.current = null;
      return;
    }

    if (!map.current) return;

    if (!locationMarker.current) {
      const element = document.createElement('div');
      const dot = document.createElement('div');

      Object.assign(element.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        backgroundColor: 'rgba(0, 101, 235, 0.18)',
        pointerEvents: 'none',
      });
      Object.assign(dot.style, {
        width: '14px',
        height: '14px',
        borderRadius: '50%',
        backgroundColor: '#0065EB',
        border: '3px solid #FFFFFF',
        boxSizing: 'border-box',
        boxShadow: '0 1px 4px rgba(0, 0, 0, 0.45)',
      });

      element.appendChild(dot);
      locationMarker.current = new Marker({ element, anchor: 'center' })
        .setLngLat(userLocation.coordinates)
        .addTo(map.current);
      locationElement.current = element;
    }

    const marker = locationMarker.current;
    const element = locationElement.current;
    if (!marker || !element) return;

    const metersPerPixel =
      (156543.03392 * Math.cos((userLocation.coordinates[1] * Math.PI) / 180)) /
      2 ** zoomLevel;
    const radius = Math.max(10, Math.min(80, userLocation.accuracy / metersPerPixel));

    Object.assign(element.style, {
      width: `${radius * 2}px`,
      height: `${radius * 2}px`,
    });
    marker.setLngLat(userLocation.coordinates);
  }, [userLocation, zoomLevel]);

  useEffect(() => {
    if (!map.current || !searchedLocation) return;

    const marker = new Marker({ color: '#0065EB' })
      .setLngLat(searchedLocation)
      .addTo(map.current);

    return () => {
      marker.remove();
    };
  }, [searchedLocation]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !mapLoaded) return;
    (instance.getSource('journal-countries') as GeoJSONSource | undefined)?.setData(mainMapCountryData(visitedCities) as any);
    visitedMarkers.current.forEach(marker => marker.remove());
    visitedMarkers.current = visitedCities.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)).map(place => {
      const button = document.createElement('button');
      button.type = 'button'; button.title = `Open ${place.city} journal trip`;
      button.setAttribute('aria-label', button.title);
      button.style.cssText = 'width:42px;height:42px;border-radius:50%;border:3px solid white;background:#167b68;box-shadow:0 2px 9px #2348;cursor:pointer;overflow:hidden;padding:0';
      if (isSafeImageUrl(place.thumbnailUrl)) {
        const photo = document.createElement('img'); photo.src = place.thumbnailUrl; photo.alt = '';
        photo.style.cssText = 'width:100%;height:100%;object-fit:cover'; button.append(photo);
      } else button.textContent = '✦';
      button.onclick = event => { event.stopPropagation(); visitedPressed(place); };
      return new Marker({ element: button, anchor: 'bottom' }).setLngLat([place.longitude!, place.latitude!]).addTo(instance);
    });
    return () => { visitedMarkers.current.forEach(marker => marker.remove()); visitedMarkers.current = []; };
  }, [visitedCities, mapLoaded]);

  return (
    <div
      ref={container}
      className="walkaround-map"
      aria-label="Map of Romania"
      style={{ position: 'absolute', inset: 0 }}
    />
  );
}
