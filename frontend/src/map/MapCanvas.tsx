import { useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { filterPoiStyle } from './filters';
import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type MapRef,
} from '@maplibre/maplibre-react-native';
import { getPoiHitRadiusPixels, MAX_ZOOM, MIN_ZOOM, PLACES, ROMANIA_BOUNDS } from './config';
import type { MapCanvasProps } from './MapCanvas.types';
import { selectMapHit, selectMapPois } from './poi';

const EVENT_PIN_IMAGE = require('../../assets/map/event-pin.png');

const MAP_IMAGES = {
  'event-pin': EVENT_PIN_IMAGE,
};

const TILT_PITCH_NATIVE = 50;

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
  tilt3d = false,
}: MapCanvasProps) {
  const filteredStyle = useMemo(() => filterPoiStyle(style, poiFilter), [style, poiFilter]);
  const camera = useRef<CameraRef>(null);
  const nativeMap = useRef<MapRef>(null);
  const currentZoom = useRef(PLACES[0].zoom);
  const center = useRef(PLACES[0].center);
  const firstTilt = useRef(true);
  useEffect(() => {
    if (firstTilt.current) { firstTilt.current = false; return; }
    camera.current?.easeTo({ center: center.current, pitch: tilt3d ? TILT_PITCH_NATIVE : 0, duration: 700 });
  }, [tilt3d]);
    useImperativeHandle(
        ref,
        () => ({
            fitCoverage: () =>
                camera.current?.fitBounds([...ROMANIA_BOUNDS[0], ...ROMANIA_BOUNDS[1]], {
                    padding: { top: 24, right: 24, bottom: 24, left: 24 },
                    duration: 900,
                    bearing: 0,
                    pitch: 0,
                }),
            goTo: position =>
                camera.current?.flyTo({ ...position, bearing: 0, pitch: 0, duration: 900 }),
            zoomBy: delta =>
                camera.current?.zoomTo(
                    Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, currentZoom.current + delta)),
                    { duration: 250 },
                ),
            resetNorth: () =>
                camera.current?.easeTo({
                    center: center.current,
                    bearing: 0,
                    pitch: 0,
                    duration: 250,
                }),
            startNavigation: (navCenter, bearing) => {
                camera.current?.flyTo({
                    center: navCenter,
                    zoom: 18.5,
                    pitch: 45,
                    bearing: bearing,
                    duration: 1200,
                });
            },
        }),
        [],
    );

    const updateSelectedPinScreenPoint = useCallback(async () => {
        if (!onSelectedPinScreenPoint) {
            return;
        }
        if (!selectedEventPinCoordinates || !nativeMap.current) {
            onSelectedPinScreenPoint(null);
            return;
        }
        try {
            const pixel = await nativeMap.current.project(selectedEventPinCoordinates);
            if (
                Array.isArray(pixel) &&
                pixel.length >= 2 &&
                Number.isFinite(pixel[0]) &&
                Number.isFinite(pixel[1])
            ) {
                onSelectedPinScreenPoint({ x: pixel[0], y: pixel[1] });
            } else {
                onSelectedPinScreenPoint(null);
            }
        } catch {
            onSelectedPinScreenPoint(null);
        }
    }, [onSelectedPinScreenPoint, selectedEventPinCoordinates]);

    useEffect(() => {
        void updateSelectedPinScreenPoint();
    }, [updateSelectedPinScreenPoint]);

  const accuracyRadius = userLocation
    ? Math.max(
        10,
        Math.min(
          80,
          userLocation.accuracy /
            ((156543.03392 * Math.cos((userLocation.coordinates[1] * Math.PI) / 180)) /
              2 ** zoomLevel),
        ),
      )
    : 0;

  const hasEventPins = Boolean(
    eventPinsData &&
      Array.isArray(eventPinsData.features) &&
      eventPinsData.features.length > 0,
  );

  return (
    <Map
      ref={nativeMap}
      mapStyle={filteredStyle}
      style={{ flex: 1 }}
      touchPitch={tilt3d}
      doubleTapZoom={false}
      attribution
      logo={false}
      tintColor="#0A656B"
      attributionPosition={{ bottom: 8, right: 8 }}
      onDidFinishLoadingMap={onReady}
      onDidFailLoadingMap={onError}
      onRegionIsChanging={() => {
        void updateSelectedPinScreenPoint();
      }}
      onRegionDidChange={event => {
        currentZoom.current = event.nativeEvent.zoom;
        center.current = event.nativeEvent.center;

        onMove({
          center: event.nativeEvent.center,
          zoom: event.nativeEvent.zoom,
        });
        void updateSelectedPinScreenPoint();
      }}
      onLongPress={async event => {
        const { lngLat, point } = event.nativeEvent;
        const poiHitRadius = getPoiHitRadiusPixels(
          currentZoom.current,
          lngLat[1],
        );

        if (nativeMap.current) {
          try {
            const poiLayers = [...(policePinsData ? ['nearby-police-layer'] : []), ...style.layers
              .filter(layer => ['poi-dot', 'poi-label'].includes(layer.id))
              .map(layer => layer.id)];
            const poiFeatures = poiLayers.length
              ? await nativeMap.current.queryRenderedFeatures(
                  [
                    [point[0] - poiHitRadius, point[1] - poiHitRadius],
                    [point[0] + poiHitRadius, point[1] + poiHitRadius],
                  ],
                  { layers: poiLayers },
                )
              : [];
            const hit = selectMapHit(poiFeatures ?? [], []);
            if (hit.poi) {
              onPoiSelect(hit.poi, lngLat, selectMapPois(poiFeatures ?? []));
              onPress?.(null, lngLat);
              return;
            }
          } catch {
            // Fall through to the coordinate-only fallback.
          }
        }

        onPoiSelect(null);
        onCoordinateSelect?.(lngLat);
      }}
      onPress={async event => {
        const { lngLat, point } = event.nativeEvent;
        const poiHitRadius = getPoiHitRadiusPixels(
          currentZoom.current,
          lngLat[1],
        );

        if (hasEventPins && onEventPinPress && nativeMap.current) {
          try {
            const pinFeatures = await nativeMap.current.queryRenderedFeatures(
              [[point[0] - 10, point[1] - 10], [point[0] + 10, point[1] + 10]],
              { layers: ['event-pins-layer'] },
            );
            const hitPinId = pinFeatures?.[0]?.properties?.pinId;
            if (typeof hitPinId === 'string' && hitPinId.length > 0) {
              onPoiSelect(null);
              onEventPinPress(hitPinId);
              return;
            }
          } catch {
            // Fall through to POI and zone query if pin layer query fails.
          }
        }

        try {
          const poiLayers = [...(policePinsData ? ['nearby-police-layer'] : []), ...style.layers
            .filter(layer => ['poi-dot', 'poi-label'].includes(layer.id))
            .map(layer => layer.id)];
          const poiFeatures = poiLayers.length
            ? await nativeMap.current?.queryRenderedFeatures(
                [
                  [point[0] - poiHitRadius, point[1] - poiHitRadius],
                  [point[0] + poiHitRadius, point[1] + poiHitRadius],
                ],
                { layers: poiLayers },
              )
            : [];
          const zoneFeatures = dangerousZonesData
            ? await nativeMap.current?.queryRenderedFeatures([point[0], point[1]], {
                layers: ['dangerous-zones-layer'],
              })
            : [];
          const hit = selectMapHit(poiFeatures ?? [], zoneFeatures ?? []);
          onPoiSelect(hit.poi, lngLat, selectMapPois(poiFeatures ?? []));
          onPress?.(hit.zone, lngLat);
        } catch {
          onPoiSelect(null);
          onPress?.(null, lngLat);
        }
      }}
    >
      <Camera
        ref={camera}
        initialViewState={{
          bounds: [...ROMANIA_BOUNDS[0], ...ROMANIA_BOUNDS[1]],
          padding: {
            top: 24,
            right: 24,
            bottom: 24,
            left: 24,
          },
        }}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
      />

      <Images images={MAP_IMAGES} />

      {/* Dangerous zones */}
      {dangerousZonesData && (
        <GeoJSONSource id="dangerous-zones-source" data={dangerousZonesData}>
          <Layer
            id="dangerous-zones-layer"
            type="fill"
            style={{
              fillColor: [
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
              fillOpacity: 0.45,
            }}
          />

          <Layer
            id="dangerous-zones-borders"
            type="line"
            style={{
              lineColor: '#d93838',
              lineWidth: 1,
              lineOpacity: 0.6,
            }}
          />
        </GeoJSONSource>
      )}

      {/* Route line */}
      {routeData && (
        <GeoJSONSource id="route-source" data={routeData}>
          <Layer
            id="route-layer"
            type="line"
            style={{
              lineColor: '#E8338F',
              lineWidth: 6,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </GeoJSONSource>
      )}

      {/* Route points: start, intermediate stops and end */}
      {routePointsData && (
        <GeoJSONSource id="route-points-source" data={routePointsData}>
          <Layer
            id="route-points-layer"
            type="circle"
            style={{
              circleColor: [
                'match',
                ['get', 'type'],
                'start',
                '#0A656B',
                'stop',
                '#F2A33A',
                'end',
                '#C81E7A',
                '#000',
              ],
              circleRadius: ['match', ['get', 'type'], 'stop', 5, 7],
              circleSortKey: ['match', ['get', 'type'], 'stop', 2, 1],
              circleStrokeWidth: 2,
              circleStrokeColor: '#ffffff',
            }}
          />
        </GeoJSONSource>
      )}

      {/* Local upcoming event pins */}
      {eventPinsData && (
        <GeoJSONSource id="event-pins-source" data={eventPinsData as any}>
          <Layer
            id="event-pins-layer"
            type="symbol"
            style={{
              iconImage: 'event-pin',
              iconAnchor: 'bottom',
              iconSize: selectedEventPinId
                ? ['case', ['==', ['get', 'pinId'], selectedEventPinId], 1.12, 0.92]
                : 0.92,
              iconAllowOverlap: true,
              iconIgnorePlacement: true,
            }}
          />
        </GeoJSONSource>
      )}

      {policePinsData && (
        <GeoJSONSource id="nearby-police-source" data={policePinsData}>
          <Layer id="nearby-police-layer" type="circle" style={{
            circleRadius: 9, circleColor: '#0F5E7A', circleStrokeWidth: 3, circleStrokeColor: '#ffffff',
          }} />
        </GeoJSONSource>
      )}

      {/* User location */}
      {userLocation && (
        <GeoJSONSource
          id="user-location"
          data={{
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: userLocation.coordinates,
            },
            properties: {
              accuracy: userLocation.accuracy,
            },
          }}
        >
          <Layer
            id="user-location-accuracy"
            type="circle"
            style={{
              circleRadius: accuracyRadius,
              circleColor: '#0A656B',
              circleOpacity: 0.18,
            }}
          />

          <Layer
            id="user-location-dot"
            type="circle"
            style={{
              circleRadius: 8,
              circleColor: '#0A656B',
              circleStrokeColor: '#FFFFFF',
              circleStrokeWidth: 3,
            }}
          />
        </GeoJSONSource>
      )}

      {/* Searched location marker */}
      {searchedLocation && (
        <Marker id="searched-location-marker" lngLat={searchedLocation} anchor="bottom">
          <View style={{ width: 30, height: 38, alignItems: 'center' }}>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: '#C81E7A',
                borderWidth: 3,
                borderColor: '#FFFFFF',
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.35)',
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: 5,
                width: 12,
                height: 12,
                backgroundColor: '#C81E7A',
                borderBottomLeftRadius: 2,
                borderBottomRightRadius: 2,
                transform: [{ rotate: '45deg' }],
              }}
            />
          </View>
        </Marker>
      )}
    </Map>
  );
}
