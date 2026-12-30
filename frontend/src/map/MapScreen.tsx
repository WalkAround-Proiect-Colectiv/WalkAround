import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { ActivityIndicator, Animated, Keyboard, PanResponder, Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '../login/components/SessionProvider';
import { Check, Compass, Layers, LocateFixed, Menu, Minus, Mountain, Play, Plus, RotateCcw, Route, ShieldAlert, MapPin, Search, Volume1, Volume2, VolumeX, X, Map as MapIcon, type LucideIcon, Pause } from 'lucide-react-native';
import type { StyleSpecification } from 'maplibre-gl';
import { Text, TextInput } from '../theme/typography';
import { colors, MIN_TOUCH, radii, shadows } from '../theme/tokens';
import { useShell } from '../theme/ui';
import MapCanvas from './MapCanvas';
import PoiFilters from './PoiFilters';
import PoiPhotos from '../poiimages/components/PoiPhotos';
import { canHavePhotos } from '../poiimages/limits';
import type { PoiFilter, EventTypeFilter } from './filters';
import { MessageSquare, SlidersHorizontal } from 'lucide-react-native';
import type { MapHandle, ScreenPoint } from './MapCanvas.types';
import { isInCoverage, MAP_STYLE_URL, PLACES } from './config';
import { BASEMAPS, buildMapStyle, DEFAULT_BASEMAP, resolveStyleResources, type Basemap } from './style';
import { commentablePoiId, type MapPoi } from './poi';
import PoiCommentsSheet from '../poi-comments/PoiCommentsSheet';
import { useUserLocalization } from './userLocalization';
import EventMapPopup from '../events/components/EventMapPopup';
import { useMapEvents } from '../hooks/useMapEvents';
import DangerousZoneButton from '../dangerous-zone/components/DangerousZoneButton';
import DangerousZoneModal from '../dangerous-zone/components/DangerousZoneModal';
import { cellToBoundary } from 'h3-js';
import { fetchDangerousZonesHeatmap } from '../dangerous-zone/api/dangerousZoneApi';
import { environment } from '../config/environment';
import { authenticatedRequest } from '../login/api/session';
import { jsonPost } from '../login/api/http';
import SavedRoutesModal from '../saved-routes/components/SavedRoutesModal';
import type { RouteInstruction } from '../audio-directions/phrases';
import { useAudioDirections } from '../hooks/useAudioDirections';
import { reversePlaceName } from './placeName';
import NearbyPolicePanel from './NearbyPolicePanel';
import { policeDistance, policePins, policePoi, type PoliceSearchResult } from './nearbyPolice';

type LatLng = { lat: number; lng: number; name?: string };
type RouteStop = { id: string; point: LatLng };

type PoiSearchResult = {
  name: string;
  detail: string;
  coordinates: [longitude: number, latitude: number];
};

const SEARCH_HANDLE_HEIGHT = 34;
const BASEMAP_KEY = 'walkaround.basemap.v1';
const BASEMAP_SWATCH: Record<Basemap, string> = {
  walkaround: '#A9D8EE',
  roads: '#E9E5DC',
  satellite: '#2F5B3A',
  terrain: '#8A6A43',
};

async function lookupPlaces(query: string, camera: { center: [number, number]; zoom: number }, signal: AbortSignal) {
  const params = new URLSearchParams({
    q: query,
    limit: '5',
    lat: String(camera.center[1]),
    lon: String(camera.center[0]),
    zoom: String(Math.round(camera.zoom)),
  });
  const response = await fetch(`${environment.apiBaseUrl}/api/places/search?${params.toString()}`, { signal });
  if (!response.ok) throw new Error('Place search unavailable');
  const result = await response.json();
  return (result as { name: string; detail: string; latitude: number; longitude: number }[])
    .filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
    .filter(place => isInCoverage(place.longitude, place.latitude))
    .map(place => ({
      name: place.name || query,
      detail: place.detail || '',
      coordinates: [place.longitude, place.latitude] as [number, number],
    }));
}


function Tool({ label, icon: Icon, onPress, disabled = false }: { label: string; icon: LucideIcon; onPress(): void; disabled?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
                    onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
                    onPress={onPress} style={({ pressed }) => [styles.tool, (disabled || pressed) && styles.dim]}>
    <Icon size={21} color={disabled ? colors.placeholder : colors.primary} />
    {hovered && <Text style={styles.tooltip}>{label}</Text>}
  </Pressable>;
}

function decodePolyline(str: string, precision = 6) {
  let index = 0, lat = 0, lng = 0, coordinates = [];
  let shift = 0, result = 0, byte = null;
  let latitude_change, longitude_change;
  const factor = Math.pow(10, precision);
  while (index < str.length) {
    byte = null; shift = 0; result = 0;
    do { byte = str.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    latitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1));
    shift = result = 0;
    do { byte = str.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    longitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += latitude_change; lng += longitude_change;
    coordinates.push([lng / factor, lat / factor]);
  }
  return coordinates;
}

function calculateBearing(startLat: number, startLng: number, destLat: number, destLng: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const startLatRad = toRad(startLat);
  const startLngRad = toRad(startLng);
  const destLatRad = toRad(destLat);
  const destLngRad = toRad(destLng);

  const y = Math.sin(destLngRad - startLngRad) * Math.cos(destLatRad);
  const x = Math.cos(startLatRad) * Math.sin(destLatRad) - Math.sin(startLatRad) * Math.cos(destLatRad) * Math.cos(destLngRad - startLngRad);

  const bearing = toDeg(Math.atan2(y, x));
  return (bearing + 360) % 360;
}

function toLocalIsoWithOffset(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    + `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

function calculateDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaphi = (lat2 - lat1) * Math.PI / 180;
  const deltalambda = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaphi/2) * Math.sin(deltaphi/2) +
      Math.cos(phi1) * Math.cos(phi2) *
      Math.sin(deltalambda/2) * Math.sin(deltalambda/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c;
}

type RouteError = { title: string; message: string; hint?: string };

const ROUTE_ERROR_HINTS: Record<string, string> = {
  POINT_IN_DANGER_ZONE: 'Move the start, stop or destination outside the dangerous area, or turn off “Avoid dangerous zones”.',
  TOO_MANY_ZONES: 'Try a shorter route or turn off “Avoid dangerous zones”.',
  NO_PATH: 'Try different points or turn off “Avoid dangerous zones”.',
};

async function parseRouteError(res: Response): Promise<RouteError> {
  let body: { title?: string; detail?: string; reason?: string } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null; // non-JSON response (e.g. gateway error page)
  }
  const fallback = res.status >= 500
    ? 'The routing service is unavailable right now. Please try again later.'
    : 'The route request could not be processed.';
  return {
    title: body?.title || 'Could not calculate route',
    message: body?.detail || fallback,
    hint: body?.reason ? ROUTE_ERROR_HINTS[body.reason] : undefined,
  };
}

export default function MapScreen() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const compactSearchLayout = windowWidth < 600;
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [mobileSearchHeight, setMobileSearchHeight] = useState(0);
  const [searchReveal] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!compactSearchLayout || !mobileSearchExpanded) {
      searchReveal.setValue(0);
      return;
    }
    Animated.timing(searchReveal, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
    return () => searchReveal.stopAnimation();
  }, [compactSearchLayout, mobileSearchExpanded, searchReveal]);
  const mobileSearchPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < -12) setMobileSearchExpanded(true);
      else if (gesture.dy > 12) setMobileSearchExpanded(false);
    },
  }), []);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const { session } = useSession();
  const shell = useShell();
  const params = useLocalSearchParams<{ safety?: string; report?: string }>();
  const [baseStyle, setBaseStyle] = useState<StyleSpecification | null>(null);
  const [basemap, setBasemap] = useState<Basemap>(DEFAULT_BASEMAP);
  const [layersOpen, setLayersOpen] = useState(false);
  const [tilt3d, setTilt3d] = useState(false);
  const [routeProgress, setRouteProgress] = useState<number | null>(null);
  const style = useMemo(() => baseStyle ? buildMapStyle(baseStyle, basemap) : null, [baseStyle, basemap]);
  useEffect(() => {
    void AsyncStorage.getItem(BASEMAP_KEY).then(saved => {
      if (BASEMAPS.some(option => option.id === saved)) setBasemap(saved as Basemap);
    }).catch(() => undefined);
  }, []);
  const chooseBasemap = useCallback((next: Basemap) => {
    setBasemap(next);
    setLayersOpen(false);
    void AsyncStorage.setItem(BASEMAP_KEY, next).catch(() => undefined);
  }, []);
  const [camera, setCamera] = useState({ center: PLACES[0].center, zoom: PLACES[0].zoom });
  const [coordinateQuery, setCoordinateQuery] = useState('');
  const showPlanTripLink = coordinateQuery.trim().length > 0;
  const [searchedLocation, setSearchedLocation] = useState<[number, number] | null>(null);
  const [coordinateError, setCoordinateError] = useState<string | null>(null);
  const [poiResults, setPoiResults] = useState<PoiSearchResult[]>([]);
  const [searchingPoi, setSearchingPoi] = useState(false);
  const [poiSearchNonce, setPoiSearchNonce] = useState(0);
  const poiSearchRequest = useRef(0);
  const immediatePoiQuery = useRef('');
  const suppressPoiQuery = useRef('');
  const currentCamera = useRef(camera);
  useEffect(() => {
    currentCamera.current = camera;
  }, [camera]);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedPoi, setSelectedPoi] = useState<MapPoi | null>(null);
  const [commentsPoi, setCommentsPoi] = useState<MapPoi | null>(null);
  const [poiCandidates, setPoiCandidates] = useState<MapPoi[]>([]);
  const [poiCandidateIndex, setPoiCandidateIndex] = useState(0);
  const poiCandidatesRef = useRef<MapPoi[]>([]);
  const poiCandidateSignatureRef = useRef('');
  const poiCandidateIndexRef = useRef(0);
  const [selectedPinScreenPoint, setSelectedPinScreenPoint] = useState<ScreenPoint | null>(null);
  const [mapLayout, setMapLayout] = useState<{ width: number; height: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [poiFilter, setPoiFilter] = useState<PoiFilter>('all');
  const [eventType, setEventType] = useState<EventTypeFilter>('all');
  const [poiDetailsHeight, setPoiDetailsHeight] = useState(0);
  const [policeOpen, setPoliceOpen] = useState(false);
  const [policeResults, setPoliceResults] = useState<PoliceSearchResult | null>(null);
  const [selectedPoliceOrigin, setSelectedPoliceOrigin] = useState<[number, number] | null>(null);
  const policePinsData = useMemo(() => policePins(policeOpen ? policeResults?.stations ?? [] : []), [policeOpen, policeResults]);
  const handlePoliceResults = useCallback((result: PoliceSearchResult | null) => {
    setPoliceResults(result);
    if (result) map.current?.goTo({
      center: result.origin,
      zoom: result.radiusMeters <= 1000 ? 13 : result.radiusMeters <= 3000 ? 12 : result.radiusMeters <= 5000 ? 11 : 10,
    });
  }, []);
  useFocusEffect(useCallback(() => () => setPoliceOpen(false), []));

  const mapEvents = useMapEvents({
    poiFilter,
    eventType,
    center: camera.center,
    signedIn: Boolean(session),
    mapReady,
  });

  const [routeMode, setRouteMode] = useState(false);
  const [routeStart, setRouteStart] = useState<LatLng | null>(null);
  const [routeEnd, setRouteEnd] = useState<LatLng | null>(null);
  const [avoidDanger, setAvoidDanger] = useState(false);
  const [routeError, setRouteError] = useState<RouteError | null>(null);
  const [activeRouteField, setActiveRouteField] = useState<string | null>(null);
  const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
  useEffect(() => {
    if (!routeStart || routeStart.name) return;
    const controller = new AbortController();
    void reversePlaceName(routeStart.lat, routeStart.lng, controller.signal)
      .then(place => {
        if (place) setRouteStart(current => current?.lat === routeStart.lat && current.lng === routeStart.lng
          ? { ...current, name: place.name }
          : current);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [routeStart]);

  useEffect(() => {
    if (!routeEnd || routeEnd.name) return;
    const controller = new AbortController();
    void reversePlaceName(routeEnd.lat, routeEnd.lng, controller.signal)
      .then(place => {
        if (place) setRouteEnd(current => current?.lat === routeEnd.lat && current.lng === routeEnd.lng
          ? { ...current, name: place.name }
          : current);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [routeEnd]);

  useEffect(() => {
    if (routeStops.length === 0) return;
    const controller = new AbortController();
    void Promise.all(routeStops.map(async stop => {
      if (stop.point.name) return { id: stop.id, name: stop.point.name };
      const place = await reversePlaceName(stop.point.lat, stop.point.lng, controller.signal);
      return { id: stop.id, name: place?.name ?? null };
    })).then(results => {
        setRouteStops(current => {
            let changed = false;

            const next = current.map(stop => {
                const resolved = results.find(result => result.id === stop.id);

                if (resolved?.name && !stop.point.name) {
                    changed = true;
                    return {
                        ...stop,
                        point: { ...stop.point, name: resolved.name },
                    };
                }

                return stop;
            });

            return changed ? next : current;
        });
    }).catch(() => {});
    return () => controller.abort();
  }, [routeStops]);
  const stopIdCounter = useRef(0);
  const [routeGeoJSON, setRouteGeoJSON] = useState<any>(null);
  const [routeInstructions, setRouteInstructions] = useState<RouteInstruction[]>([]);
  const [isNavigating, setIsNavigating] = useState(false);
  const [showSavedRoutes, setShowSavedRoutes] = useState(false);
  const [activeSavedRouteId, setActiveSavedRouteId] = useState<number | null>(null);
  const [showArrivalAlert, setShowArrivalAlert] = useState(false);
  const lastClickedCoords = useRef<[number, number] | null>(null);

  const { userLocation, locating, error: locationError, locate } = useUserLocalization(map);
  const locateRef = useRef(locate);
  useEffect(() => {
    locateRef.current = locate;
  }, [locate]);

  useFocusEffect(useCallback(() => {
    if (mapReady) void locateRef.current();
  }, [mapReady]));

  const displayedError = error ?? locationError;

  function searchCoordinates() {
    const query = coordinateQuery.trim();
    const parts = query.split(',').map(value => value.trim());
    const values = parts.map(value => Number(value));
    const isCoordinatePair = parts.length === 2 && parts.every(value => value !== '')
      && values.every(value => Number.isFinite(value));
    setCoordinateError(null);
    setPoiResults([]);

    if (isCoordinatePair) {
      const [latitude, longitude] = values;
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        setCoordinateError('Latitude must be between -90 and 90, and longitude between -180 and 180.');
        return;
      }
      if (!isInCoverage(longitude, latitude)) {
        setCoordinateError('That location is outside the downloaded map coverage (Romania).');
        return;
      }
      handleMapCoordinateSelect([longitude, latitude]);
      map.current?.goTo({ center: [longitude, latitude], zoom: 14 });
      return;
    }

    if (!query) {
      setCoordinateError('Enter coordinates or a place name to search.');
      return;
    }

    if (poiResults.length > 0) {
      selectPoiResult(poiResults[0]);
      return;
    }
    immediatePoiQuery.current = query;
    setPoiSearchNonce(value => value + 1);
  }

  async function handlePauseAndSaveRoute() {
    setIsNavigating(false);
    map.current?.resetNorth();
    if (!session || !routeStart || !routeEnd) return;
    try {
      const payload = {
        startLat: routeStart.lat,
        startLng: routeStart.lng,
        endLat: routeEnd.lat,
        endLng: routeEnd.lng
      };
      if (activeSavedRouteId)
      {
        await authenticatedRequest(`/api/v1/saved-routes/${activeSavedRouteId}`, {
          ...jsonPost(payload),
          method: 'PUT'
        });
        console.log('Route successfully updated!');
      }
      else
      {
        await authenticatedRequest('/api/v1/saved-routes', jsonPost(payload));
        console.log('New route successfully saved!');
      }

    } catch (err) {
      console.error('Error saving/updating route:', err);
    }
  }

  function handleRecenter() {
    if (!userLocation || !routeEnd) return;

    const userLat = userLocation.coordinates[1];
    const userLng = userLocation.coordinates[0];
    const bearing = calculateBearing(userLat, userLng, routeEnd.lat, routeEnd.lng);

    map.current?.startNavigation([userLng, userLat], bearing);
  }

  function handleResumeSavedRoute(destination: { lat: number; lng: number }, routeId: number)
  {
    setShowSavedRoutes(false);
    setRouteMode(true);
    setActiveSavedRouteId(routeId);
    if (userLocation)
    {
      setRouteStart({ lat: userLocation.coordinates[1], lng: userLocation.coordinates[0] });
      map.current?.goTo({ center: [userLocation.coordinates[0], userLocation.coordinates[1]], zoom: 15 });
    }
    else
    {
      setRouteStart({ lat: camera.center[1], lng: camera.center[0] });
    }
    setRouteEnd(destination);
    setActiveRouteField(null);
  }

  function handleMapCoordinateSelect([longitude, latitude]: [number, number]) {
    if (!isInCoverage(longitude, latitude)) {
      setCoordinateError('That location is outside the downloaded map coverage (Romania).');
      return;
    }

    setMobileSearchExpanded(false);
    Keyboard.dismiss();
    poiSearchRequest.current += 1;
    setSearchingPoi(false);
    setPoiResults([]);
    setSearchedLocation([longitude, latitude]);
    setCoordinateQuery(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
    setCoordinateError(null);
    setSelectedZoneInfo(null);
    setPoiCandidates([]);
    poiCandidatesRef.current = [];
    poiCandidateSignatureRef.current = '';
    poiCandidateIndexRef.current = 0;
    setPoiCandidateIndex(0);
    mapEvents.clearSelection();
    setSelectedPoi({
      id: 'selected-coordinate',
      name: 'Selected location',
      category: `Latitude ${latitude.toFixed(6)}, longitude ${longitude.toFixed(6)}`,
      sources: '',
      attribution: '',
      licenses: '',
      coordinates: [longitude, latitude],
    });
  }

  function selectPoiResult(result: PoiSearchResult) {
    suppressPoiQuery.current = result.name;
    handleMapCoordinateSelect(result.coordinates);
    setCoordinateQuery(result.name);
    map.current?.goTo({ center: result.coordinates, zoom: 15 });
    setSelectedPoi({
      name: result.name,
      category: result.detail || 'Search Result',
      coordinates: result.coordinates
    } as MapPoi);
  }

  useEffect(() => {
    const query = coordinateQuery.trim();
    const isPartialCoordinatePair = /^[-+]?\d*\.?\d*\s*,\s*[-+]?\d*\.?\d*$/.test(query);
    const requestId = ++poiSearchRequest.current;
    if (query.length < 2 || isPartialCoordinatePair || suppressPoiQuery.current === query) {
      if (suppressPoiQuery.current === query) suppressPoiQuery.current = '';
      const resetTimeout = setTimeout(() => {
        if (requestId !== poiSearchRequest.current) return;
        setPoiResults([]);
        setSearchingPoi(false);
      }, 0);
      return () => clearTimeout(resetTimeout);
    }

    const controller = new AbortController();
    const delay = immediatePoiQuery.current === query ? 0 : 300;
    if (delay === 0) immediatePoiQuery.current = '';
    const timeout = setTimeout(async () => {
      if (requestId !== poiSearchRequest.current) return;
      setCoordinateError(null);
      setPoiResults([]);
      setSearchingPoi(true);
      try {
        const matches = await lookupPlaces(query, currentCamera.current, controller.signal);
        if (requestId !== poiSearchRequest.current) return;
        setPoiResults(matches);
        if (matches.length === 0) setCoordinateError(`No places found for “${query}”.`);
      } catch {
        if (requestId === poiSearchRequest.current && !controller.signal.aborted) {
          setCoordinateError('Place search failed. Check your connection and try again.');
        }
      } finally {
        if (requestId === poiSearchRequest.current) setSearchingPoi(false);
      }
    }, delay);

    return () => { clearTimeout(timeout); controller.abort(); };
  }, [coordinateQuery, poiSearchNonce]);
  const [isSelectingLocation, setIsSelectingLocation] = useState(false);
  const [zoneModalVisible, setZoneModalVisible] = useState(false);
  const [reportLocation, setReportLocation] = useState<{lat: number, lng: number} | null>(null);
  const [selectedZoneInfo, setSelectedZoneInfo] = useState<{ categories: string[], intensity: number } | null>(null);
  const [dangerousZonesData, setDangerousZonesData] = useState<any>({
    type: 'FeatureCollection',
    features: []
  });

  const audioDangerZones = useMemo(
    () => ((dangerousZonesData?.features ?? []) as any[])
      .map(feature => ({
        h3Index: feature?.properties?.h3Index as string,
        topCategories: (feature?.properties?.topCategories ?? []) as string[],
      }))
      .filter(zone => typeof zone.h3Index === 'string'),
    [dangerousZonesData]
  );
  const audioRouteCoordinates = useMemo<[number, number][]>(
    () => (routeGeoJSON?.geometry?.coordinates ?? []) as [number, number][],
    [routeGeoJSON]
  );
  const {
    mode: audioMode,
    cycleMode: cycleAudioMode,
    speakStartCue,
    speakArrivalCue,
  } = useAudioDirections({
    instructions: routeInstructions,
    userLocation,
    isNavigating,
    signedIn: Boolean(session),
    dangerZones: audioDangerZones,
    routeCoordinates: audioRouteCoordinates,
  });

  const routePointsData = useMemo(() => {
    const features: any[] = [];
    if (routeStart) features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [routeStart.lng, routeStart.lat] }, properties: { type: 'start' } });
    routeStops.forEach(stop => features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [stop.point.lng, stop.point.lat] }, properties: { type: 'stop' } }));
    if (routeEnd) features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [routeEnd.lng, routeEnd.lat] }, properties: { type: 'end' } });
    return features.length > 0 ? { type: 'FeatureCollection' as const, features } : null;
  }, [routeStart, routeStops, routeEnd]);
  useEffect(() => {
    if (!style) return;
    async function loadZones() {
      try {
        const heatmapData = await fetchDangerousZonesHeatmap();
        const features = heatmapData.map(zone => {
          const boundary = cellToBoundary(zone.h3Index, true);
          return {
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [boundary] },
            properties: { h3Index: zone.h3Index, intensity: zone.intensity, topCategories: zone.topCategories }
          };
        });
        setDangerousZonesData({
          type: 'FeatureCollection',
          features: features
        });
      }
      catch (e) {
        console.warn('Danger-zone overlays are unavailable; the map can still be used.', e);
      }
    }
    loadZones();
  }, [session, style]);

  useEffect(() => {
    const wsBaseUrl = process.env.EXPO_PUBLIC_WS_URL?.trim();
    if (!wsBaseUrl) {
      console.warn("EXPO_PUBLIC_WS_URL is not defined in .env");
      return;
    }
    const wsUrl = `${wsBaseUrl.replace(/\/+$/, '').replace(/\/ws\/dangerous-zones$/, '')}/ws/dangerous-zones`;
    const ws = new WebSocket(wsUrl);
    ws.onopen = () => {
      console.log('Connected to real-time service');
    };
    ws.onmessage = (event) => {
      try {
        const newZoneEvent = JSON.parse(event.data);
        setDangerousZonesData((prevData: any) => {
          const currentFeatures = prevData?.features ? [...prevData.features] : [];
          const existingFeatureIndex = currentFeatures.findIndex(
              (f: any) => f.properties.h3Index === newZoneEvent.h3Index
          );

          if (existingFeatureIndex !== -1) {
            const existingFeature = { ...currentFeatures[existingFeatureIndex] };
            existingFeature.properties = { ...existingFeature.properties };
            existingFeature.properties.intensity += 1;

            if (newZoneEvent.topCategories && newZoneEvent.topCategories.length > 0) {
              const newCategories = newZoneEvent.topCategories[0];
              if (!existingFeature.properties.topCategories.includes(newCategories)) {
                existingFeature.properties.topCategories.push(newCategories);
              }
            }
            currentFeatures[existingFeatureIndex] = existingFeature;
          } else {
            const boundary = cellToBoundary(newZoneEvent.h3Index, true);
            const newFeature = {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [boundary] },
              properties: {
                h3Index: newZoneEvent.h3Index,
                intensity: newZoneEvent.intensity || 1,
                topCategories: newZoneEvent.topCategories
              }
            };
            currentFeatures.push(newFeature);
          }
          return {
            type: 'FeatureCollection',
            features: currentFeatures
          };
        });
      } catch (e) {
        console.error("Error when processing realtime event", e);
      }
    };

    ws.onerror = () => {
      // The realtime feed is optional; avoid console.error, which shows a red error toast in development.
      console.warn(`Realtime danger-zone updates are unavailable (could not reach ${wsUrl}).`);
    };

    return () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Map request timed out', 'TimeoutError')), 15000);
    fetch(MAP_STYLE_URL, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Style unavailable');
      const result = await response.json();
      if (result.version !== 8 || !result.sources || !Array.isArray(result.layers)) throw new Error('Invalid map style');
      if (!controller.signal.aborted) setBaseStyle(resolveStyleResources(result, response.url || MAP_STYLE_URL));
    }).catch(() => {
      if (!controller.signal.aborted) { setError('Could not load the map. Check your connection and retry.'); setLoading(false); }
      else if (controller.signal.reason?.name === 'TimeoutError') { setError('Map request timed out. Please retry.'); setLoading(false); }
    }).finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [attempt]);

  useEffect(() => {
    if (!style || !loading) return;
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('The map is taking too long to load. Check your connection or retry.');
    }, 20000);
    return () => clearTimeout(timeout);
  }, [style, loading]);

  useEffect(() => {
    if (!routeStart || !routeEnd) return;
    const controller = new AbortController();
    const baseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

    const calculateRoute = async () => {
      try {
        const res = await fetch(`${baseUrl}/api/v1/routes/pedestrian`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            start: { lat: routeStart.lat, lng: routeStart.lng },
            end: { lat: routeEnd.lat, lng: routeEnd.lng },
            stops: routeStops.map(s => ({ lat: s.point.lat, lng: s.point.lng })),
            avoidDanger,
            departureTime: avoidDanger ? toLocalIsoWithOffset() : undefined,
          }),
        });

        if (!res.ok) {
          const problem = await parseRouteError(res);
          if (controller.signal.aborted) return;
          setRouteGeoJSON(null);
          setRouteInstructions([]);
          setRouteError(problem);
          return;
        }

        const data = await res.json();
        if (controller.signal.aborted) return;

        if (data?.trip?.legs?.length) {
          let allCoords: number[][] = [];
          let allInstructions: RouteInstruction[] = [];

          data.trip.legs.forEach((leg: any) => {
            const legCoords = decodePolyline(leg.shape, 6);
            allCoords = allCoords.concat(legCoords);
            if (leg.maneuvers) {
              const legInstructions: RouteInstruction[] = leg.maneuvers.map((m: any) => ({
                instruction: m.instruction,
                distanceMeters: m.length * 1000,
                coordinate: legCoords[m.begin_shape_index] as [number, number],
                type: m.type,
                verbalAlert: m.verbal_transition_alert_instruction,
                verbalPre: m.verbal_pre_transition_instruction,
              }));
              allInstructions = allInstructions.concat(legInstructions);
            }
          });

          setRouteGeoJSON({ type: 'Feature', geometry: { type: 'LineString', coordinates: allCoords } });
          setRouteInstructions(allInstructions);
          setRouteError(null);
          console.log('Extracted Instructions for TTS:', allInstructions);
        } else {
          setRouteGeoJSON(null);
          setRouteInstructions([]);
          setRouteError({ title: 'No route found', message: 'No walking route could be found between the selected points.' });
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        console.error('Failed to calculate route:', err);
        setRouteGeoJSON(null);
        setRouteInstructions([]);
        setRouteError({ title: 'Connection problem', message: 'Could not reach the server. Check your internet connection and try again.' });
      }
    };

    void calculateRoute();
    return () => controller.abort();
  }, [routeStart, routeEnd, routeStops, avoidDanger]);

  useEffect(() => {
    if (isNavigating && userLocation && routeEnd) {
      const userLat = userLocation.coordinates[1];
      const userLng = userLocation.coordinates[0];

      const distanceToDestination = calculateDistanceInMeters(userLat, userLng, routeEnd.lat, routeEnd.lng);
      if (distanceToDestination <= 10)
      {
        /* eslint-disable react-hooks/set-state-in-effect */
        speakArrivalCue();
        setIsNavigating(false);
        map.current?.resetNorth();
        setShowArrivalAlert(true);
        setTimeout(() => setShowArrivalAlert(false), 5000);
        /* eslint-enable react-hooks/set-state-in-effect */
        return;
      }
      let currentBearing = userLocation.heading;
      if (currentBearing === null || currentBearing === undefined) {
        const destLat = routeGeoJSON?.geometry?.coordinates?.[1]?.[1] || routeEnd.lat;
        const destLng = routeGeoJSON?.geometry?.coordinates?.[1]?.[0] || routeEnd.lng;
        currentBearing = calculateBearing(userLat, userLng, destLat, destLng);
      }
      if (!policeOpen) map.current?.startNavigation([userLng, userLat], currentBearing);
    }
  }, [userLocation, isNavigating, routeEnd, routeGeoJSON, speakArrivalCue, policeOpen]);

  function addStop() {
    const id = `stop-${++stopIdCounter.current}`;
    setRouteStops(stops => {
      const previous = stops.length > 0
        ? stops[stops.length - 1].point
        : (routeStart ?? { lat: camera.center[1], lng: camera.center[0] });
      return [...stops, { id, point: previous }];
    });
    setActiveRouteField(id);
  }

  function removeStop(id: string) {
    setRouteStops(stops => stops.filter(s => s.id !== id));
    setActiveRouteField(field => (field === id ? null : field));
  }

  function handleEventPinPress(pinId: string) {
    setSelectedPoi(null);
    setPoiCandidates([]);
    poiCandidatesRef.current = [];
    poiCandidateSignatureRef.current = '';
    poiCandidateIndexRef.current = 0;
    setPoiCandidateIndex(0);
    setSearchedLocation(null);
    setSelectedZoneInfo(null);
    mapEvents.selectPin(pinId);
  }

  function applyPoiCandidate(poi: MapPoi, coordinates?: [number, number]) {
    const coordsToUse = poi.coordinates || coordinates || lastClickedCoords.current || camera.center;
    setSearchedLocation(coordsToUse);
    setSelectedPoi({
      ...poi,
      coordinates: coordsToUse,
    });
    setSelectedPoliceOrigin(poi.id.startsWith('nearby-police:') ? policeResults?.origin ?? null : null);
    mapEvents.clearSelection();
  }

  function selectPoiCandidate(delta: number) {
    const candidates = poiCandidatesRef.current;
    if (candidates.length < 2) return;
    const nextIndex = (poiCandidateIndexRef.current + delta + candidates.length) % candidates.length;
    poiCandidateIndexRef.current = nextIndex;
    setPoiCandidateIndex(nextIndex);
    applyPoiCandidate(candidates[nextIndex]);
  }

  function handlePoiSelect(poi: MapPoi | null, coordinates?: [number, number], candidates: MapPoi[] = []) {
    if (poi) {
      setMobileSearchExpanded(false);
      Keyboard.dismiss();
      const uniqueCandidates = candidates.length ? candidates : [poi];
      const signature = uniqueCandidates.map(candidate => candidate.id).sort().join('|');
      let targetIndex = uniqueCandidates.findIndex(candidate => candidate.id === poi.id);
      if (targetIndex < 0) targetIndex = 0;

      if (uniqueCandidates.length > 1 && poiCandidateSignatureRef.current === signature) {
        const selectedIndex = uniqueCandidates.findIndex(candidate => candidate.id === selectedPoi?.id);
        targetIndex = selectedIndex >= 0
          ? (selectedIndex + 1) % uniqueCandidates.length
          : targetIndex;
      }

      poiCandidatesRef.current = uniqueCandidates;
      poiCandidateSignatureRef.current = uniqueCandidates.length > 1 ? signature : '';
      poiCandidateIndexRef.current = targetIndex;
      setPoiCandidates(uniqueCandidates);
      setPoiCandidateIndex(targetIndex);
      applyPoiCandidate(uniqueCandidates[targetIndex], coordinates);
    }
    else
    {
      setSelectedPoi(null);
      setPoiCandidates([]);
      poiCandidatesRef.current = [];
      poiCandidateSignatureRef.current = '';
      poiCandidateIndexRef.current = 0;
      setPoiCandidateIndex(0);
      setSearchedLocation(null);
    }
  }

  function handleMapClick(zone: { intensity: number; categories: string[] } | null, coords?: [number, number]) {
    if (coords) {
      lastClickedCoords.current = coords;
    }
    if (routeMode && activeRouteField && coords && !policeOpen) {
      const point = { lng: coords[0], lat: coords[1] };
      if (activeRouteField === 'start') {
        setRouteStart(point);
        if (!routeEnd) setActiveRouteField('end');
        else setActiveRouteField(null);
      } else if (activeRouteField === 'end') {
        setRouteEnd(point);
        setActiveRouteField(null);
      } else {
        setRouteStops(stops => stops.map(s => (s.id === activeRouteField ? { ...s, point } : s)));
        setActiveRouteField(null);
      }
      return;
    }
    mapEvents.clearSelection();
    if (zone) {
      setSelectedZoneInfo({ intensity: zone.intensity, categories: zone.categories });
    } else {
      setSelectedZoneInfo(null);
    }
  }

  function retryMap() {
    setLoading(true);
    setMapReady(false);
    setError(null);
    setBaseStyle(null);
    setSelectedPoi(null);
    setSelectedZoneInfo(null);
    mapEvents.clearSelection();
    setAttempt(value => value + 1);
  }

  function handleReportPress() {
    setPoliceOpen(false);
    if (!session) {
      router.push('/login');
      return;
    }
    setSelectedPoi(null);
    setSelectedZoneInfo(null);
    mapEvents.clearSelection();
    setIsSelectingLocation(true);
  }

  function handleConfirmLocation() {
    setReportLocation({ lat: camera.center[1], lng: camera.center[0] });
    setIsSelectingLocation(false);
    setZoneModalVisible(true);
  }

  const previewFrame = useRef<number | null>(null);
  const stopPreview = useCallback(() => {
    if (previewFrame.current !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(previewFrame.current);
    previewFrame.current = null;
  }, []);
  const playPreview = useCallback(() => {
    stopPreview();
    if (process.env.EXPO_OS !== 'web' || typeof requestAnimationFrame !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setRouteProgress(null);
      return;
    }
    const duration = 3200;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      if (t >= 1) {
        previewFrame.current = null;
        setRouteProgress(null);
        return;
      }
      setRouteProgress(eased);
      previewFrame.current = requestAnimationFrame(tick);
    };
    setRouteProgress(0);
    previewFrame.current = requestAnimationFrame(tick);
  }, [stopPreview]);
  useEffect(() => {
    // The preview animation is driven from here; progress must reset when the route changes.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (routeGeoJSON && !isNavigating) playPreview();
    else { stopPreview(); setRouteProgress(null); }
    /* eslint-enable react-hooks/set-state-in-effect */
    return stopPreview;
  }, [routeGeoJSON, isNavigating, playPreview, stopPreview]);

  const safetyParam = params.safety;
  const reportParam = params.report;
  useEffect(() => {
    if (safetyParam !== 'police' && reportParam !== '1') return;
    /* eslint-disable react-hooks/set-state-in-effect */
    router.setParams({ safety: undefined, report: undefined });
    if (safetyParam === 'police') {
      setMobileSearchExpanded(false);
      handlePoiSelect(null);
      mapEvents.clearSelection();
      setPoliceResults(null);
      setPoliceOpen(true);
    } else {
      handleReportPress();
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // Handlers are recreated every render; the param change is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safetyParam, reportParam]);

  const selectedPoliceDistance = policeResults?.stations
    .find(station => `nearby-police:${station.id}` === selectedPoi?.id)?.distanceMeters;

  const topBase = shell.desktop ? shell.topOffset + 20 : Math.max(insets.top, 12) + 4;
  const sideInset = shell.desktop ? 28 : 12;
  const searchPanelOffset = shell.bottomOffset + (compactSearchLayout
    ? (mobileSearchExpanded ? mobileSearchHeight + 12 : SEARCH_HANDLE_HEIGHT + 12)
    : 24);

  const screenBottomOffset = (selectedPoi ? poiDetailsHeight : 0) + searchPanelOffset;

  return <View style={styles.screen}>
    <View
        style={styles.map}
        onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setMapLayout(current =>
              current && current.width === width && current.height === height
                  ? current
                  : { width, height },
          );
        }}
    >
      {style && (
          <MapCanvas
              key={attempt}
              ref={map}
              style={style}
              tilt3d={tilt3d}
              routeProgress={routeProgress}
              poiFilter={poiFilter}
              userLocation={userLocation}
              searchedLocation={searchedLocation}
              zoomLevel={camera.zoom}
              dangerousZonesData={dangerousZonesData}
              routeData={routeGeoJSON}
              routePointsData={routePointsData}
              eventPinsData={mapEvents.geoJSON}
              policePinsData={policePinsData}
              selectedEventPinId={mapEvents.selectedPinId}
              selectedEventPinCoordinates={mapEvents.selectedPin?.coordinates ?? null}
              onEventPinPress={routeMode && activeRouteField ? undefined : handleEventPinPress}
              onSelectedPinScreenPoint={setSelectedPinScreenPoint}
              onMove={setCamera}
              onCoordinateSelect={handleMapCoordinateSelect}
              onPoiSelect={handlePoiSelect}
              onReady={() => {
                setLoading(false);
                setMapReady(true);
              }}
              onError={() => {
                setLoading(false);
                setMapReady(false);
                setError('Some map resources could not load. Check your connection or retry.');
              }}
              onPress={handleMapClick}
          />
      )}
      {mapEvents.selectedEvent && selectedPinScreenPoint && !routeMode && !isSelectingLocation && (
          <EventMapPopup
              event={mapEvents.selectedEvent}
              currentIndex={mapEvents.selectedEventIndex}
              totalCount={mapEvents.selectedPinCount}
              screenPoint={selectedPinScreenPoint}
              containerWidth={mapLayout?.width ?? windowWidth}
              containerHeight={mapLayout?.height ?? windowHeight}
              topInset={Math.max(insets.top, 12)}
              onClose={mapEvents.clearSelection}
              onPrevious={mapEvents.previousEvent}
              onNext={mapEvents.nextEvent}
              onSeeMore={selected => {
                mapEvents.clearSelection();
                router.push({
                  pathname: '/events/details',
                  params: { localityKey: selected.localityKey, eventKey: selected.key },
                });
              }}
          />
      )}
      {loading && <View pointerEvents="none" style={styles.loading}><ActivityIndicator color={colors.primary} accessibilityLabel="Loading map" /></View>}

      {isSelectingLocation && (
          <View style={styles.centerPin} pointerEvents="none">
            <MapPin size={42} color={colors.danger} />
          </View>
      )}

      {routeMode && !isNavigating && !policeOpen && (
          <View style={[styles.routeOverlay, { top: topBase + 60, left: sideInset }]}>
            <Text style={styles.routeOverlayTitle}>Plan your route</Text>

            <Pressable onPress={() => setActiveRouteField('start')} style={[styles.routeInput, activeRouteField === 'start' && styles.routeInputActive]}>
              <View style={[styles.routeDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.routeInputText}>{routeStart ? `Start: ${routeStart.name || 'Selected starting location'}` : 'Tap map to select start point'}</Text>
            </Pressable>

            {routeStops.map((stop, index) => (
                <View key={stop.id} style={styles.routeStopRow}>
                  <Pressable
                      onPress={() => setActiveRouteField(stop.id)}
                      style={[styles.routeInput, styles.routeStopInput, activeRouteField === stop.id && styles.routeInputActive]}>
                    <View style={[styles.routeDot, { backgroundColor: '#B87A0A' }]} />
                    <Text style={styles.routeInputText}>
                      {`Stop ${index + 1}: ${stop.point.name || 'Selected stop location'}`}
                    </Text>
                  </Pressable>
                  <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove stop ${index + 1}`}
                      onPress={() => removeStop(stop.id)}
                      style={styles.removeStopBtn}>
                    <X size={18} color={colors.ink2} />
                  </Pressable>
                </View>
            ))}

            <Pressable accessibilityRole="button" accessibilityLabel="Add stop" onPress={addStop} style={styles.addStopBtn}>
              <Plus size={16} color={colors.primary} />
              <Text style={styles.addStopText}>Add stop</Text>
            </Pressable>

            <Pressable onPress={() => setActiveRouteField('end')} style={[styles.routeInput, activeRouteField === 'end' && styles.routeInputActive]}>
              <View style={[styles.routeDot, { backgroundColor: colors.routeStrong }]} />
              <Text style={styles.routeInputText}>{routeEnd ? `Dest: ${routeEnd.name || 'Selected destination'}` : 'Tap map to select destination'}</Text>
            </Pressable>

            <View style={styles.avoidDangerRow}>
              <ShieldAlert size={18} color={colors.danger} />
              <Text style={styles.avoidDangerText}>Avoid dangerous zones</Text>
              <Switch
                accessibilityLabel="Avoid dangerous zones"
                value={avoidDanger}
                onValueChange={setAvoidDanger}
                trackColor={{ false: '#D9D2C2', true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>

            {routeError && (
              <View accessibilityRole="alert" style={styles.routeError}>
                <Text style={styles.routeErrorTitle}>{routeError.title}</Text>
                <Text style={styles.routeErrorText}>{routeError.message}</Text>
                {!!routeError.hint && <Text style={styles.routeErrorHint}>{routeError.hint}</Text>}
              </View>
            )}

            <View style={styles.routeActions}>
              <Pressable style={styles.routeCloseBtn} onPress={() => { setRouteMode(false); setActiveRouteField(null); setRouteStart(null); setRouteEnd(null); setRouteGeoJSON(null); setRouteInstructions([]); setRouteError(null); setIsNavigating(false); setActiveSavedRouteId(null); }}>
                <Text style={styles.routeCloseText}>Cancel</Text>
              </Pressable>

              {routeGeoJSON && (
                  <Pressable style={styles.routeStartBtn} onPress={() => {
                    if (!routeEnd) return;
                    let startPoint = routeStart;
                    if (userLocation) {
                      const userLat = userLocation.coordinates[1];
                      const userLng = userLocation.coordinates[0];
                      const isDifferent = !routeStart ||
                          Math.abs(userLat - routeStart.lat) > 0.0001 ||
                          Math.abs(userLng - routeStart.lng) > 0.0001;
                      if (isDifferent) {
                        startPoint = { lat: userLat, lng: userLng };
                        setRouteStart(startPoint);
                      }
                    }

                    if (startPoint)
                    {
                      const destLat = routeGeoJSON?.geometry?.coordinates?.[1]?.[1] || routeEnd.lat;
                      const destLng = routeGeoJSON?.geometry?.coordinates?.[1]?.[0] || routeEnd.lng;
                      const initialBearing = calculateBearing(startPoint.lat, startPoint.lng, destLat, destLng);

                      setIsNavigating(true);
                      speakStartCue(routeInstructions);
                      map.current?.startNavigation([startPoint.lng, startPoint.lat], initialBearing);
                    }
                  }}>
                    <Text style={styles.routeStartText}>Start</Text>
                  </Pressable>
              )}
            </View>
          </View>
      )}

      {showArrivalAlert && (
          <View style={styles.arrivalAlertContainer}>
            <Text style={styles.arrivalAlertText}>You have arrived at your destination!</Text>
          </View>
      )}

      {isNavigating && !session && !policeOpen && (
          <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign in to hear audio directions"
              style={[styles.audioSignInHint, { top: topBase + 64 }]}
              onPress={() => router.push('/login')}>
            <VolumeX size={15} color={colors.primary} />
            <Text style={styles.audioSignInHintText}>Sign in to hear audio directions</Text>
          </Pressable>
      )}

        <View style={[styles.leftControlsOverlay, { bottom: searchPanelOffset, left: sideInset }]}>
            {isNavigating && session && (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      audioMode === 'full' ? 'Audio directions: all. Switch to danger zone alerts only'
                        : audioMode === 'danger' ? 'Audio directions: danger zone alerts only. Switch to off'
                        : 'Audio directions: off. Switch to all directions'
                    }
                    style={styles.recenterNavBtn}
                    onPress={cycleAudioMode}>
                    {audioMode === 'full' ? <Volume2 size={22} color={colors.primary} />
                      : audioMode === 'danger' ? <Volume1 size={22} color={colors.primary} />
                      : <VolumeX size={22} color={colors.primary} />}
                </Pressable>
            )}
            {isNavigating && (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Pause and save route"
                    style={styles.pauseRouteBtn}
                    onPress={handlePauseAndSaveRoute}>
                    <Pause size={20} color="#ffffff" />
                </Pressable>
            )}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={isNavigating ? 'Recenter on route' : 'Find my location'}
                disabled={!style || loading || locating}
                style={styles.recenterNavBtn}
                onPress={() => {
                    if (isNavigating)
                    {
                        handleRecenter();
                    }
                    else
                    {
                        locate();
                    }
                }}>
                {locating ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                    <LocateFixed size={22} color={colors.primary} />
                )}
            </Pressable>
        </View>

      <PoiFilters visible={filtersOpen} poiFilter={poiFilter} eventType={eventType} signedIn={Boolean(session)}
        onClose={() => setFiltersOpen(false)} onChange={(poi, type) => {
          setPoiFilter(poi); setEventType(type); setSelectedPoi(null); mapEvents.clearSelection();
        }} />
      <View style={[styles.mapMenu, { top: topBase, left: sideInset }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={menuOpen ? 'Close map tools' : 'Open map tools'}
                   accessibilityState={{ expanded: menuOpen }} onPress={() => setMenuOpen(open => !open)} style={styles.menuButton}>
          {menuOpen ? <X size={22} color={colors.primary} /> : <Menu size={22} color={colors.primary} />}
        </Pressable>
        {menuOpen && <View style={styles.menuPanel}>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); setFiltersOpen(true); }} style={styles.menuItem}>
            <SlidersHorizontal size={20} color={colors.primary} /><Text style={styles.menuItemText}>Map filters{poiFilter !== 'all' || eventType !== 'all' ? ' • Active' : ''}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {
            setMenuOpen(false);
            setMobileSearchExpanded(false);
            handlePoiSelect(null);
            mapEvents.clearSelection();
            setPoliceResults(null);
            setPoliceOpen(true);
          }} style={styles.menuItem}>
            <ShieldAlert size={20} color={colors.primary} /><Text style={styles.menuItemText}>Nearby police stations</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {
            setMenuOpen(false);
            mapEvents.clearSelection();
            setRouteMode(true);
            if (userLocation)
            {
              setRouteStart({ lat: userLocation.coordinates[1], lng: userLocation.coordinates[0] });
              map.current?.goTo({ center: [userLocation.coordinates[0], userLocation.coordinates[1]], zoom: 15 });
            }
            else
            {
              setRouteStart({ lat: camera.center[1], lng: camera.center[0] });
            }

            setActiveRouteField('end');
          }} style={styles.menuItem}>
            <MapIcon size={20} color={colors.primary} /><Text style={styles.menuItemText}>Route search</Text>
          </Pressable>
          {session && (
              <Pressable accessibilityRole="button" onPress={() => {
                setMenuOpen(false);
                setShowSavedRoutes(true);
              }} style={styles.menuItem}>
                <Route size={20} color={colors.primary} /><Text style={styles.menuItemText}>My routes</Text>
              </Pressable>
          )}
        </View>}
      </View>

      {policeOpen && <View style={[styles.policePanel, { bottom: searchPanelOffset + 12, left: sideInset, display: selectedPoi ? 'none' : 'flex' }]}>
        <NearbyPolicePanel maxHeight={Math.max(240, Math.min(320, windowHeight * 0.4))}
          onResults={handlePoliceResults}
          onSelect={station => {
            const poi = policePoi(station);
            handlePoiSelect(poi, poi.coordinates);
            map.current?.goTo({ center: [station.longitude, station.latitude], zoom: 15 });
          }}
          onClose={() => setPoliceOpen(false)} />
      </View>}

      <View style={[styles.tools, { top: topBase + (shell.desktop ? 68 : 0), right: sideInset }]}>
        <Tool label="Zoom in" icon={Plus} disabled={!style || loading} onPress={() => map.current?.zoomBy(1)} />
        <Tool label="Zoom out" icon={Minus} disabled={!style || loading} onPress={() => map.current?.zoomBy(-1)} />
        <Tool label="Reset north" icon={Compass} disabled={!style || loading} onPress={() => map.current?.resetNorth()} />
        <Tool label={layersOpen ? 'Close map styles' : 'Map styles'} icon={Layers} onPress={() => setLayersOpen(open => !open)} />
        <Pressable accessibilityRole="button" accessibilityLabel={tilt3d ? 'Switch to flat view' : 'Switch to 3D view'}
                   accessibilityState={{ selected: tilt3d }} disabled={!style || loading}
                   onPress={() => setTilt3d(on => !on)}
                   style={[styles.tool, tilt3d && styles.toolActive, (!style || loading) && styles.dim]}>
          <Text style={[styles.toolBadge, tilt3d && styles.toolBadgeActive]}>3D</Text>
        </Pressable>
        {routeGeoJSON && !isNavigating && process.env.EXPO_OS === 'web' && (
          <Tool label="Replay route preview" icon={Play} onPress={playPreview} />
        )}
      </View>
      {layersOpen && <View accessibilityRole="menu" style={[styles.layersPanel, { top: topBase + (shell.desktop ? 68 : 64), right: sideInset + 56 }]}>
        <Text style={styles.layersTitle}>Map style</Text>
        {BASEMAPS.map(option => {
          const selected = option.id === basemap;
          return <Pressable key={option.id} accessibilityRole="menuitem" accessibilityState={{ selected }}
                            accessibilityLabel={`${option.label}. ${option.hint}`}
                            onPress={() => chooseBasemap(option.id)}
                            style={[styles.layerOption, selected && styles.layerOptionActive]}>
            <View style={[styles.layerSwatch, { backgroundColor: BASEMAP_SWATCH[option.id] }]}>
              {option.id === 'terrain' && <Mountain size={18} color="#ffffff" />}
            </View>
            <View style={styles.layerText}>
              <Text style={styles.layerLabel}>{option.label}</Text>
              <Text numberOfLines={1} style={styles.layerHint}>{option.hint}</Text>
            </View>
            {selected && <Check size={18} color={colors.primary} />}
          </Pressable>;
        })}
        {process.env.EXPO_OS !== 'web' && <Text style={styles.layerNote}>3D tilts the map. Terrain relief is available on web.</Text>}
      </View>}
      {displayedError && <View style={[styles.error, { bottom: searchPanelOffset, left: sideInset + 64, right: sideInset + 64 }]}><Text accessibilityRole="alert" style={styles.errorText}>{displayedError}</Text>
        {error && <Tool label="Retry map" icon={RotateCcw} onPress={retryMap} />}
      </View>}
    </View>
    {selectedPoi && <View
      onLayout={event => {
        const h = event.nativeEvent.layout.height;
        setPoiDetailsHeight(prev => (prev === h ? prev : h));
      }}
      style={[
        styles.poiDetails,
        { paddingBottom: shell.bottomOffset + (compactSearchLayout && !mobileSearchExpanded ? SEARCH_HANDLE_HEIGHT + 4 : 12) },
      ]}>
      <View style={styles.poiHeading}>
        <Text accessibilityRole="header" style={styles.poiName}>{selectedPoi.name}</Text>
        {poiCandidates.length > 1 && (
          <View style={styles.poiPager} accessibilityRole="group" accessibilityLabel="Nearby POIs">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous nearby POI"
              onPress={() => selectPoiCandidate(-1)}
              style={styles.poiPagerButton}
            >
              <Text style={styles.poiPagerArrow}>‹</Text>
            </Pressable>
            <Text style={styles.poiPagerCount}>{poiCandidateIndex + 1}/{poiCandidates.length}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next nearby POI"
              onPress={() => selectPoiCandidate(1)}
              style={styles.poiPagerButton}
            >
              <Text style={styles.poiPagerArrow}>›</Text>
            </Pressable>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!commentablePoiId(selectedPoi) && <Tool label="Comments" icon={MessageSquare} onPress={() => setCommentsPoi(selectedPoi)} />}
          <Tool
              label="Calculate Route"
              icon={Route}
              disabled={selectedPoi.id.startsWith('nearby-police:') && !selectedPoliceOrigin && !userLocation}
              onPress={() => {
                const destCoords = selectedPoi.coordinates || searchedLocation || camera.center;
                const policeStart = selectedPoi.id.startsWith('nearby-police:') ? selectedPoliceOrigin : null;
                if (selectedPoi.id.startsWith('nearby-police:')) {
                  setPoliceOpen(false);
                  setRouteStops([]);
                  setActiveSavedRouteId(null);
                  setIsNavigating(false);
                }
                setSelectedPoi(null);
                setPoiCandidates([]);
                poiCandidatesRef.current = [];
                poiCandidateSignatureRef.current = '';
                poiCandidateIndexRef.current = 0;
                setPoiCandidateIndex(0);
                setCoordinateQuery('');
                setPoiResults([]);
                setSearchedLocation(null);
                setCoordinateError(null);
                setRouteMode(true);
                if (userLocation)
                {
                  setRouteStart({ lat: userLocation.coordinates[1], lng: userLocation.coordinates[0] });
                }
                else if (policeStart)
                {
                  setRouteStart({ lat: policeStart[1], lng: policeStart[0] });
                }
                else
                {
                  setRouteStart({ lat: camera.center[1], lng: camera.center[0] });
                }
                setRouteEnd({ lat: destCoords[1], lng: destCoords[0], name: selectedPoi.name });
                setActiveRouteField(null);
              }}
          />
          <Tool
              label="Close place details"
              icon={X}
              onPress={() => {
                setSelectedPoi(null);
                setPoiCandidates([]);
                poiCandidatesRef.current = [];
                poiCandidateSignatureRef.current = '';
                poiCandidateIndexRef.current = 0;
                setPoiCandidateIndex(0);
                setCoordinateQuery('');
                setPoiResults([]);
                setSearchedLocation(null);
                setCoordinateError(null);
              }}
          />
        </View>
      </View>
      <ScrollView style={styles.poiDescription}>
        <Text style={styles.poiCategory}>{selectedPoi.category}</Text>
        {selectedPoliceDistance !== undefined && <Text style={styles.poiMetadata}>
          {policeDistance(selectedPoliceDistance)} straight-line from your searched position
        </Text>}
        {!!selectedPoi.sources && <Text style={styles.poiMetadata}>{selectedPoi.sources}</Text>}
        {!!selectedPoi.attribution && <Text style={styles.poiMetadata}>{selectedPoi.attribution}</Text>}
        {!!selectedPoi.licenses && <Text style={styles.poiMetadata}>{selectedPoi.licenses}</Text>}
        {canHavePhotos(selectedPoi.id) && <PoiPhotos key={selectedPoi.id} poiId={selectedPoi.id} poiName={selectedPoi.name} />}
      </ScrollView>
    </View>}

    {commentsPoi && <PoiCommentsSheet key={`${commentsPoi.id}-${session?.user.id ?? 'guest'}`} poi={commentsPoi} onClose={() => setCommentsPoi(null)} />}

    <View style={[styles.searchArea, compactSearchLayout ? styles.searchAreaCompact : null,
      compactSearchLayout && mobileSearchExpanded ? styles.searchAreaExpanded : null, compactSearchLayout ? {
        bottom: shell.bottomOffset,
        maxHeight: Math.max(180, Math.min(440, windowHeight - Math.max(insets.top, 12) - 30 - shell.bottomOffset)),
        paddingBottom: mobileSearchExpanded ? 8 : undefined,
      } : { top: topBase, left: shell.desktop ? 96 : 70, right: shell.desktop ? 112 : 70, alignSelf: 'center', maxWidth: 560 }]}
          onLayout={event => setMobileSearchHeight(height => height === event.nativeEvent.layout.height ? height : event.nativeEvent.layout.height)}>
      {compactSearchLayout && <View style={[styles.mobileSearchHandle, mobileSearchExpanded && styles.mobileSearchHandleExpanded]}>
        <Pressable
            {...mobileSearchPanResponder.panHandlers}
            accessibilityRole="button"
            accessibilityLabel={mobileSearchExpanded ? 'Hide location search' : 'Show location search'}
            accessibilityState={{ expanded: mobileSearchExpanded }}
            onPress={event => {
              event.stopPropagation();
              setMobileSearchExpanded(expanded => !expanded);
            }}
            style={[styles.mobileSearchHandleTarget, mobileSearchExpanded ? styles.mobileSearchHandleTargetExpanded : styles.mobileSearchHandleCollapsed]}
        >
          <View style={styles.mobileSearchGrip} />
        </Pressable>
      </View>}
      {(!compactSearchLayout || mobileSearchExpanded) && <Animated.View style={compactSearchLayout ? {
        opacity: searchReveal,
        transform: [{ translateY: searchReveal.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      } : undefined}>
        <View style={!compactSearchLayout && showPlanTripLink ? styles.desktopSearchGroup : undefined}>
          <View style={[styles.searchRow, !compactSearchLayout && showPlanTripLink && styles.searchRowJoinedTop]}>
            <Search size={19} color={colors.primary} style={styles.searchIcon} />
            <TextInput
                accessibilityLabel="Search coordinates or places"
                accessibilityHint="Enter latitude and longitude, or a place name, then press Enter"
                value={coordinateQuery}
                onChangeText={value => { setCoordinateQuery(value); setCoordinateError(null); setPoiResults([]); }}
                onSubmitEditing={searchCoordinates}
                placeholder="Search places or coordinates"
                placeholderTextColor={colors.placeholder}
                returnKeyType="search"
                editable
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.searchInput}
            />
            {searchingPoi ? <ActivityIndicator size="small" color={colors.primary} style={styles.searchSpinner} /> : (searchedLocation || coordinateQuery.length > 0) && <Pressable
                accessibilityRole="button"
                accessibilityLabel={searchedLocation ? 'Clear search and remove map marker' : 'Clear search'}
                onPress={() => { setSearchedLocation(null); setCoordinateQuery(''); setPoiResults([]); setCoordinateError(null); }}
                style={styles.clearMarkerButton}
            ><X size={20} color={colors.primary} /></Pressable>}
          </View>
          {showPlanTripLink && <Pressable
              accessibilityRole="button"
              accessibilityLabel="Plan a trip"
              onPress={() => { if (compactSearchLayout) setMobileSearchExpanded(false); router.push('/trip-plan'); }}
              style={[styles.planTripSearchLink, !compactSearchLayout && styles.planTripSearchLinkJoined]}
          >
            <View style={styles.planTripSearchIcon}><Route size={20} color={colors.primary} /></View>
            <Text style={styles.planTripSearchText}>Plan a trip</Text>
            <Plus size={23} color={colors.primary} />
          </Pressable>}
          {poiResults.length > 0 && <View style={[styles.poiResults, !compactSearchLayout && showPlanTripLink && styles.poiResultsJoined]}>
            <ScrollView
                style={styles.poiResultsList}
                keyboardShouldPersistTaps="always"
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
            >
              {poiResults.map((result, index) => <Pressable
                  key={`${result.name}-${result.coordinates[0]}-${result.coordinates[1]}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${result.name}${result.detail ? `, ${result.detail}` : ''}`}
                  onPress={() => {
                    selectPoiResult(result);
                  }}
                  style={[styles.poiResult, index > 0 && styles.poiResultBorder]}
              >
                <MapPin size={17} color={colors.primary} />
                <View style={styles.poiResultText}>
                  <Text numberOfLines={1} style={styles.poiResultName}>{result.name}</Text>
                  {!!result.detail && <Text numberOfLines={1} style={styles.poiResultDetail}>{result.detail}</Text>}
                </View>
              </Pressable>)}
            </ScrollView>
            <Text style={styles.poiAttribution}>Place search by Photon · © OpenStreetMap contributors</Text>
          </View>}
          {coordinateError && <Text accessibilityRole="alert" style={styles.coordinateError}>{coordinateError}</Text>}
        </View>
      </Animated.View>}
    </View>

    {selectedZoneInfo && !routeMode && (
        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>
            Dangerous Zone (Intensity: {selectedZoneInfo.intensity})
          </Text>
          <Text style={styles.infoCardText}>
            Reported for: {selectedZoneInfo.categories.join(', ')}
          </Text>
          <Pressable onPress={() => setSelectedZoneInfo(null)} style={styles.closeInfoButton}>
            <Text style={styles.closeInfoText}>Close</Text>
          </Pressable>
        </View>
    )}

    <View style={[styles.bottomOverlayArea, { bottom: screenBottomOffset }]}>
      {isSelectingLocation ? (
          <View style={styles.actionButtonsRow}>
            <Pressable style={styles.cancelButton} onPress={() => setIsSelectingLocation(false)}><Text style={styles.cancelText}>Cancel</Text></Pressable>
            <Pressable style={styles.confirmButton} onPress={handleConfirmLocation}><Text style={styles.confirmText}>Confirm Location</Text></Pressable>
          </View>
      ) : (!selectedPoi && <DangerousZoneButton onPress={handleReportPress} />)}
    </View>
    {reportLocation && (
        <DangerousZoneModal
            visible={zoneModalVisible}
            onClose={() => {
              setZoneModalVisible(false);
              setReportLocation(null);
            }}
            currentLat={reportLocation.lat}
            currentLng={reportLocation.lng}
            onSuccess={() => {
              console.log('Dangerous zone reported successfully!');
            }}
        />
    )}
    {!selectedPoi && !compactSearchLayout && (
      <View pointerEvents="none" style={[styles.coordinateBadge, { bottom: 20 }]}>
        <MapPin size={13} color={colors.primary} />
        <Text style={styles.coordinates}>{camera.center[1].toFixed(4)}, {camera.center[0].toFixed(4)} · z{camera.zoom.toFixed(1)}</Text>
        {locating && <ActivityIndicator size="small" color={colors.primary} accessibilityLabel="Finding your location" />}
      </View>
    )}
    {session && (
        <SavedRoutesModal
            visible={showSavedRoutes}
            onClose={() => setShowSavedRoutes(false)}
            onSelectRoute={handleResumeSavedRoute}
        />
    )}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  mapMenu: { position: 'absolute', left: 12, top: 16, zIndex: 25, alignItems: 'flex-start' },
  menuButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.white, boxShadow: shadows.float },
  menuPanel: { width: 252, marginTop: 8, padding: 8, borderRadius: 24, borderCurve: 'continuous', backgroundColor: colors.white, gap: 2, boxShadow: shadows.s2 },
  menuItem: { minHeight: MIN_TOUCH + 2, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13 },
  menuItemText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  map: { flex: 1, position: 'relative', backgroundColor: '#E6EEF0', overflow: 'hidden' },
  policePanel: { position: 'absolute', left: 12, right: 64, maxWidth: 400, zIndex: 24 },
  tools: { position: 'absolute', right: 12, top: 16, gap: 8, zIndex: 22 },
  tool: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.white, boxShadow: shadows.s1 },
  toolActive: { backgroundColor: colors.primary },
  toolBadge: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  toolBadgeActive: { color: colors.white },
  dim: { opacity: 0.55 },
  tooltip: { position: 'absolute', right: 56, backgroundColor: colors.ink, color: colors.white, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radii.small, width: 130, fontSize: 12, fontWeight: '600' },
  layersPanel: { position: 'absolute', width: 276, padding: 10, borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.white, gap: 4, boxShadow: shadows.s3, zIndex: 30 },
  layersTitle: { color: colors.ink2, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', paddingHorizontal: 8, paddingTop: 4, paddingBottom: 4 },
  layerOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 6, paddingRight: 12, borderRadius: 20, borderCurve: 'continuous' },
  layerOptionActive: { backgroundColor: colors.primarySoft },
  layerSwatch: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  layerText: { flex: 1, minWidth: 0 },
  layerLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  layerHint: { color: colors.ink2, fontSize: 12, marginTop: 1 },
  layerNote: { color: colors.ink2, fontSize: 12, lineHeight: 17, paddingHorizontal: 8, paddingTop: 6 },
  loading: { position: 'absolute', top: 18, alignSelf: 'center', backgroundColor: colors.white, padding: 12, borderRadius: radii.pill, boxShadow: shadows.s1 },
  error: { position: 'absolute', left: 12, right: 12, bottom: 44, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: colors.dangerBg, borderRadius: radii.input, borderCurve: 'continuous', boxShadow: shadows.s1 },
  errorText: { flex: 1, color: colors.danger, fontSize: 14, fontWeight: '600' },
  poiDetails: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, backgroundColor: colors.bg, boxShadow: shadows.s3 },
  poiHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  poiName: { flex: 1, fontSize: 20, fontWeight: '600', color: colors.ink, fontFamily: 'YoungSerif_400Regular' },
  poiPager: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  poiPagerButton: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  poiPagerArrow: { color: colors.primary, fontSize: 24, lineHeight: 26, marginTop: -2 },
  poiPagerCount: { minWidth: 38, textAlign: 'center', color: colors.ink2, fontSize: 12, fontWeight: '600' },
  poiDescription: { maxHeight: 110 },
  poiCategory: { color: colors.primary, fontSize: 14, fontWeight: '700', marginBottom: 6, textTransform: 'capitalize' },
  poiMetadata: { color: colors.ink2, fontSize: 12, lineHeight: 18 },
  coordinateBadge: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.white,
    boxShadow: shadows.s1 },
  coordinates: { color: colors.ink, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  centerPin: { position: 'absolute', top: '50%', left: '50%', marginLeft: -21, marginTop: -42, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  bottomOverlayArea: { position: 'absolute', right: 20, zIndex: 100, alignItems: 'flex-end' },
  actionButtonsRow: { flexDirection: 'row', gap: 12 },
  confirmButton: { backgroundColor: colors.danger, paddingHorizontal: 22, minHeight: 50, justifyContent: 'center', borderRadius: radii.pill, boxShadow: shadows.float },
  confirmText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  cancelButton: { backgroundColor: colors.white, paddingHorizontal: 22, minHeight: 50, justifyContent: 'center', borderRadius: radii.pill, boxShadow: shadows.float },
  cancelText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  infoCard: { position: 'absolute', bottom: 150, left: 20, right: 20, maxWidth: 420, backgroundColor: colors.white, padding: 18, borderRadius: radii.card, borderCurve: 'continuous', boxShadow: shadows.s2, zIndex: 110 },
  infoCardTitle: { fontWeight: '700', fontSize: 16, color: colors.danger, marginBottom: 8 },
  infoCardText: { color: colors.ink, fontSize: 14 },
  closeInfoButton: { marginTop: 8, minHeight: MIN_TOUCH, justifyContent: 'center' },
  closeInfoText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  searchArea: { position: 'absolute', left: 70, right: 70, zIndex: 20 },
  searchAreaCompact: { left: 12, right: 12 },
  searchAreaExpanded: { left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 8, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, backgroundColor: colors.bg, boxShadow: shadows.s3 },
  desktopSearchGroup: { borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.white, overflow: 'hidden', boxShadow: shadows.s2 },
  mobileSearchHandle: { height: SEARCH_HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  mobileSearchHandleExpanded: { height: 20 },
  mobileSearchHandleTarget: { width: 90, height: SEARCH_HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  mobileSearchHandleTargetExpanded: { height: 20 },
  mobileSearchHandleCollapsed: { justifyContent: 'flex-end', paddingBottom: 1 },
  mobileSearchGrip: { width: 78, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: radii.pill, paddingHorizontal: 18, minHeight: 56, boxShadow: shadows.s2 },
  searchRowJoinedTop: { borderBottomWidth: 1, borderBottomColor: colors.line, borderRadius: 0, boxShadow: 'none' },
  planTripSearchLink: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 10, borderRadius: radii.pill, backgroundColor: colors.white, boxShadow: shadows.s1 },
  planTripSearchLinkJoined: { marginTop: 0, borderBottomWidth: 1, borderBottomColor: colors.line, borderRadius: 0, boxShadow: 'none' },
  planTripSearchIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.primarySoft },
  planTripSearchText: { flex: 1, color: colors.primary, fontSize: 15, fontWeight: '700' },
  searchIcon: { marginRight: 11, flexShrink: 0 },
  searchInput: { flex: 1, flexShrink: 1, minWidth: 0, height: 54, color: colors.ink, fontSize: 15 },
  searchSpinner: { marginLeft: 8 },
  clearMarkerButton: { width: MIN_TOUCH, height: MIN_TOUCH, flexShrink: 0, marginLeft: 4, marginRight: -8, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  poiResults: { backgroundColor: colors.white, borderRadius: radii.card, borderCurve: 'continuous', marginTop: 8, paddingTop: 5, maxHeight: 280, overflow: 'hidden', boxShadow: shadows.s2 },
  poiResultsJoined: { marginTop: 0, borderRadius: 0, boxShadow: 'none' },
  poiResultsList: { flexShrink: 1, maxHeight: 230 },
  poiResult: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 11 },
  poiResultBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  poiResultText: { flex: 1, minWidth: 0 },
  poiResultName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  poiResultDetail: { fontSize: 13, color: colors.ink2, marginTop: 2 },
  poiAttribution: { fontSize: 11, color: colors.ink2, textAlign: 'center', paddingHorizontal: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  coordinateError: { backgroundColor: colors.dangerBg, color: colors.danger, padding: 12, borderRadius: radii.input, marginTop: 6, fontSize: 13, fontWeight: '600', overflow: 'hidden' },
  routeOverlay: {
    position: 'absolute',
    left: 12,
    width: 308,
    maxWidth: '92%',
    backgroundColor: colors.white,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 18,
    boxShadow: shadows.s3,
    zIndex: 100
  },

  routeError: { backgroundColor: colors.dangerBg, borderRadius: radii.input, padding: 12, marginBottom: 6, gap: 2 },
  routeErrorTitle: { fontSize: 13, fontWeight: '700', color: colors.danger },
  routeErrorText: { fontSize: 13, color: colors.danger },
  routeErrorHint: { fontSize: 12, color: colors.ink2, marginTop: 4 },

  avoidDangerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, marginBottom: 6 },
  avoidDangerText: { flex: 1, fontSize: 14, color: colors.ink },
  routeOverlayTitle: { fontSize: 20, color: colors.ink, marginBottom: 12, fontFamily: 'YoungSerif_400Regular' },
  routeInput: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 50, borderWidth: 1.5, borderColor: 'transparent', borderRadius: radii.input, borderCurve: 'continuous', marginBottom: 10, backgroundColor: colors.surface2 },
  routeStopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  routeStopInput: { flex: 1, marginBottom: 0 },
  removeStopBtn: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  addStopBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingHorizontal: 4, marginBottom: 6 },
  addStopText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  routeInputActive: { borderColor: colors.primary, backgroundColor: colors.white },
  routeDot: { width: 12, height: 12, borderRadius: 6 },
  routeInputText: { fontSize: 14, color: colors.ink, flex: 1 },
  routeActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  routeCloseBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 12 },
  routeCloseText: { color: colors.ink2, fontWeight: '700', fontSize: 15 },
  routeStartBtn: { backgroundColor: colors.routeStrong, minHeight: 50, justifyContent: 'center', paddingHorizontal: 28, borderRadius: radii.pill, boxShadow: shadows.float },
  routeStartText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  leftControlsOverlay: { position: 'absolute', left: 20, alignItems: 'center', zIndex: 100, gap: 12 },
  recenterNavBtn: { backgroundColor: colors.white, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.float },
  pauseRouteBtn: { backgroundColor: colors.routeStrong, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.float },
  audioSignInHint: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, paddingHorizontal: 16, minHeight: MIN_TOUCH, borderRadius: radii.pill, boxShadow: shadows.s1, zIndex: 100 },
  audioSignInHintText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  arrivalAlertContainer: { position: 'absolute', top: 120, alignSelf: 'center', backgroundColor: colors.safeInk, paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.pill, boxShadow: shadows.float, zIndex: 101 },
  arrivalAlertText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  calculateRouteBtn: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 20, borderRadius: radii.pill, marginTop: 12,},
  calculateRouteBtnText: {color: colors.white, fontWeight: '700', fontSize: 15,},
});
