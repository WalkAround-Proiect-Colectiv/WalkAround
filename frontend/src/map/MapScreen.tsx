import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { ActivityIndicator, Animated, Keyboard, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '../login/components/SessionProvider';
import MapInboxNotice from '../notifications/components/MapInboxNotice';
import { useMapInboxNotice } from '../notifications/useMapInboxNotice';
import {Bell, CloudSun, CalendarDays, Compass, LocateFixed, Menu, Minus, Plus, RotateCcw, Route, ShieldAlert, UserRound, MapPin, Search, Volume1, Volume2, VolumeX, X, Map as MapIcon, type LucideIcon, Pause, Share2, ArrowLeft} from 'lucide-react-native';
import type { StyleSpecification } from 'maplibre-gl';
import MapCanvas from './MapCanvas';
import PoiFilters from './PoiFilters';
import PoiDetails from './PoiDetails';
import PoiPhotos from '../poiimages/components/PoiPhotos';
import { canHavePhotos } from '../poiimages/limits';
import type { PoiFilter, EventTypeFilter } from './filters';
import { BookOpen, MessageSquare, SlidersHorizontal } from 'lucide-react-native';
import type { MapHandle, ScreenPoint } from './MapCanvas.types';
import { EVENT_PIN_MIN_ZOOM, isInCoverage, MAP_STYLE_URL, PLACES } from './config';
import { resolveStyleResources, styleMap } from './style';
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
import { authenticatedFetch, authenticatedRequest, refreshSession } from '../login/api/session';
import { jsonPost } from '../login/api/http';
import SavedRoutesModal from '../saved-routes/components/SavedRoutesModal';
import type { RouteInstruction } from '../audio-directions/phrases';
import { useAudioDirections } from '../hooks/useAudioDirections';
import { reversePlaceName } from './placeName';
import NearbyPolicePanel from './NearbyPolicePanel';
import TransitPanel from '../transit/components/TransitPanel';
import TravelModeSwitch from '../transit/components/TravelModeSwitch';
import { useTransitRoutes } from '../transit/useTransitRoutes';
import type { TravelMode } from '../transit/types';
import { policeDistance, policePins, policePoi, type PoliceSearchResult } from './nearbyPolice';
import SearchHistoryPanel from './SearchHistoryPanel';
import { parseCoordinateSearch, type RecentLocationSearch } from './searchHistory';
import { useLocationSearchHistory } from '../hooks/useLocationSearchHistory';

type LatLng = { lat: number; lng: number; name?: string };
type RouteStop = { id: string; point: LatLng };

type PoiSearchResult = {
  name: string;
  detail: string;
  coordinates: [longitude: number, latitude: number];
};

export const mapRedirectState = {
  lat: null as number | null,
  lng: null as number | null,
  title: null as string | null,
  desc: null as string | null,
  /** Set when the target is a known map place, so its own panel opens instead of a name lookup. */
  poiId: null as string | null,
  consume() {
    const state = { lat: this.lat, lng: this.lng, title: this.title, desc: this.desc, poiId: this.poiId };
    this.lat = null;
    this.lng = null;
    this.title = null;
    this.desc = null;
    this.poiId = null;
    return state;
  }
};

const SEARCH_HANDLE_HEIGHT = 34;

const BLUE = '#0065EB';

async function lookupPlaces(query: string, camera: { center: [number, number]; zoom: number }, signal: AbortSignal) {
  const params = new URLSearchParams({
    q: query,
    limit: '5',
    lat: String(camera.center[1]),
    lon: String(camera.center[0]),
    zoom: String(Math.round(camera.zoom)),
  });
  const response = await authenticatedFetch(`${environment.apiBaseUrl}/api/places/search?${params.toString()}`, { signal });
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
    <Icon size={21} color={disabled ? '#9aa3ae' : '#0065EB'} />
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
  const { unreadCount, showPopup, dismissPopup } = useMapInboxNotice(session?.user.id ?? null);
  const searchHistory = useLocationSearchHistory(session?.user.id ?? null);
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const { pickingForGroup } = useLocalSearchParams<{ pickingForGroup?: string }>();
  const [redirectData] = useState(() => ({
    lat: mapRedirectState.lat,
    lng: mapRedirectState.lng,
    title: mapRedirectState.title,
    desc: mapRedirectState.desc,
    poiId: mapRedirectState.poiId
  }));
  const initialLat = redirectData.lat ?? NaN;
  const initialLng = redirectData.lng ?? NaN;
  const title = redirectData.title;
  const desc = redirectData.desc;
  const redirectPoiId = redirectData.poiId;
  useEffect(() => {
    mapRedirectState.lat = null;
    mapRedirectState.lng = null;
    mapRedirectState.title = null;
    mapRedirectState.desc = null;
    mapRedirectState.poiId = null;
  }, []);
  const hasSharedLocation = !Number.isNaN(initialLat) && !Number.isNaN(initialLng) && !pickingForGroup;
  const [camera, setCamera] = useState({
    center: hasSharedLocation ? [initialLng, initialLat] as [number, number] : PLACES[0].center,
    zoom: hasSharedLocation ? 16 : PLACES[0].zoom
  });
  const initialSearchText = hasSharedLocation && title && title !== 'Pinned Location' ? title : (hasSharedLocation ? `${initialLat.toFixed(5)}, ${initialLng.toFixed(5)}` : '');
  const [coordinateQuery, setCoordinateQuery] = useState(initialSearchText);
  const showPlanTripLink = coordinateQuery.trim().length > 0;
  const [searchedLocation, setSearchedLocation] = useState<[number, number] | null>(hasSharedLocation ? [initialLng, initialLat] : null);
  const [coordinateError, setCoordinateError] = useState<string | null>(null);
  const [poiResults, setPoiResults] = useState<PoiSearchResult[]>([]);
  const [searchingPoi, setSearchingPoi] = useState(false);
  const [poiSearchNonce, setPoiSearchNonce] = useState(0);
  const poiSearchRequest = useRef(0);
  const immediatePoiQuery = useRef('');
  const suppressPoiQuery = useRef(initialSearchText);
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
  const [poiFilter, setPoiFilter] = useState<PoiFilter[]>([]);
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
  const [travelMode, setTravelMode] = useState<TravelMode>('walk');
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
    if (mapReady && !hasSharedLocation) {
      void locateRef.current();
    }
  }, [mapReady, hasSharedLocation]));

  useEffect(() => {
    if (mapReady && hasSharedLocation) {
      map.current?.goTo({ center: [initialLng, initialLat], zoom: 16 });
      if (!title || title === 'Pinned Location') {
        setSelectedPoi(null);
      } else if (redirectPoiId) {
        setSelectedPoi({
          id: redirectPoiId,
          name: title,
          category: desc || 'Place',
          coordinates: [initialLng, initialLat],
          sources: 'OpenStreetMap',
          attribution: 'OpenStreetMap contributors',
          licenses: 'ODbL-1.0'
        });
      } else {
        const controller = new AbortController();
        lookupPlaces(title, { center: [initialLng, initialLat], zoom: 16 }, controller.signal)
            .then(matches => {
              if (matches.length > 0) {
                setSelectedPoi({
                  id: 'shared-location',
                  name: matches[0].name,
                  category: matches[0].detail || desc || 'Shared Location',
                  coordinates: [initialLng, initialLat],
                  sources: '',
                  attribution: '',
                  licenses: ''
                } as MapPoi);
              } else {
                setSelectedPoi({
                  id: 'shared-location',
                  name: title,
                  category: desc || 'Location from chat',
                  coordinates: [initialLng, initialLat],
                  sources: '',
                  attribution: '',
                  licenses: ''
                } as MapPoi);
              }
            })
            .catch(() => {
              setSelectedPoi({
                id: 'shared-location',
                name: title,
                category: desc || 'Location from chat',
                coordinates: [initialLng, initialLat],
                sources: '',
                attribution: '',
                licenses: ''
              } as MapPoi);
            });
      }
    }
  }, [mapReady, hasSharedLocation, initialLng, initialLat, title, desc, redirectPoiId]);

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
      searchHistory.rememberSearch(query);
      return;
    }

    if (!query) {
      setCoordinateError('Enter coordinates or a place name to search.');
      return;
    }
    searchHistory.rememberSearch(query);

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

  function selectRecentSearch({ query }: RecentLocationSearch) {
    searchHistory.dismiss();
    searchHistory.rememberSearch(query);
    const coordinates = parseCoordinateSearch(query);
    if (coordinates) {
      handleMapCoordinateSelect(coordinates);
      if (isInCoverage(coordinates[0], coordinates[1])) map.current?.goTo({ center: coordinates, zoom: 14 });
      return;
    }
    immediatePoiQuery.current = query;
    setCoordinateQuery(query);
  }

  function selectPoiResult(result: PoiSearchResult) {
    searchHistory.dismiss();
    searchHistory.rememberSearch(coordinateQuery);
    searchHistory.rememberView(result);
    suppressPoiQuery.current = result.name;
    handleMapCoordinateSelect(result.coordinates);
    setCoordinateQuery(result.name);
    map.current?.goTo({ center: result.coordinates, zoom: 15 });
    setSelectedPoi({
      id: 'selected-coordinate',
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
  const transitDangerCells = useMemo(() => audioDangerZones.map(zone => zone.h3Index), [audioDangerZones]);
  const transit = useTransitRoutes(routeStart, routeEnd, transitDangerCells);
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

  const accessToken = session?.accessToken ?? null;
  const expiresAt = session?.expiresAt ?? null;

  useEffect(() => {
    const wsBaseUrl = process.env.EXPO_PUBLIC_WS_URL?.trim();
    if (!wsBaseUrl) {
      console.warn("EXPO_PUBLIC_WS_URL is not defined in .env");
      return;
    }
    if (!accessToken || !expiresAt) {
      return;
    }
    const wsBase = wsBaseUrl.replace(/\/+$/, '').replace(/\/ws\/dangerous-zones$/, '');
    const wsEndpoint = `${wsBase}/ws/dangerous-zones`;
    const wsUrl = `${wsEndpoint}?token=${encodeURIComponent(accessToken)}`;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (Date.parse(expiresAt) <= Date.now() + 30_000) {
        refreshSession().catch(() => { if (!closed) retry = setTimeout(connect, 5000); });
        return;
      }
      ws = new WebSocket(wsUrl);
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
        console.warn(`Realtime danger-zone updates are unavailable (could not reach ${wsEndpoint}).`);
      };

      ws.onclose = () => {
        if (!closed) retry = setTimeout(connect, 5000);
      };
    };

    connect();

    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, [accessToken, expiresAt]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Map request timed out', 'TimeoutError')), 15000);
    fetch(MAP_STYLE_URL, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Style unavailable');
      const result = await response.json();
      if (result.version !== 8 || !result.sources || !Array.isArray(result.layers)) throw new Error('Invalid map style');
      if (!controller.signal.aborted) setStyle(styleMap(resolveStyleResources(result, response.url || MAP_STYLE_URL)));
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
    if (travelMode !== 'walk' || !routeStart || !routeEnd) return;
    const controller = new AbortController();
    const baseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

    const calculateRoute = async () => {
      try {
        const res = await authenticatedFetch(`${baseUrl}/api/v1/routes/pedestrian`, {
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
  }, [travelMode, routeStart, routeEnd, routeStops, avoidDanger]);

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
    setStyle(null);
    setSelectedPoi(null);
    setSelectedZoneInfo(null);
    mapEvents.clearSelection();
    setAttempt(value => value + 1);
  }

  function handleReportPress() {
    setPoliceOpen(false);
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

  const selectedPoliceDistance = policeResults?.stations
    .find(station => `nearby-police:${station.id}` === selectedPoi?.id)?.distanceMeters;

  const searchPanelOffset = compactSearchLayout && mobileSearchExpanded
    ? mobileSearchHeight + 12
    : Math.max(insets.bottom, 12) + 64;

  const screenBottomOffset = (selectedPoi ? poiDetailsHeight : 0) + searchPanelOffset;

  return <View style={styles.screen}>
    {pickingForGroup && (
        <View style={[styles.pickingBanner, { paddingTop: Math.max(insets.top, 12) }]}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.pickingBackBtn}>
            <ArrowLeft size={20} color="#0065EB" />
          </Pressable>
          <Text style={styles.pickingBannerText}>Select a location to share</Text>
        </View>
    )}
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
              poiFilter={poiFilter}
              userLocation={userLocation}
              searchedLocation={searchedLocation}
              zoomLevel={camera.zoom}
              dangerousZonesData={dangerousZonesData}
              routeData={travelMode === 'transit' ? transit.routeData : routeGeoJSON}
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
      {mapEvents.selectedEvent && selectedPinScreenPoint && !routeMode && !isSelectingLocation && camera.zoom >= EVENT_PIN_MIN_ZOOM && (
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
      {loading && <View pointerEvents="none" style={styles.loading}><ActivityIndicator color="#0065EB" accessibilityLabel="Loading map" /></View>}

      {isSelectingLocation && (
          <View style={styles.centerPin} pointerEvents="none">
            <MapPin size={42} color="#d93838" />
          </View>
      )}

      {routeMode && !isNavigating && !policeOpen && (
          <View style={[styles.routeOverlay, { top: Math.max(insets.top, 12) + 64 }]}>
            <Text style={styles.routeOverlayTitle}>Plan your route</Text>
            <TravelModeSwitch value={travelMode} onChange={setTravelMode} />

            <Pressable onPress={() => setActiveRouteField('start')} style={[styles.routeInput, activeRouteField === 'start' && styles.routeInputActive]}>
              <View style={[styles.routeDot, { backgroundColor: '#0065EB' }]} />
              <Text style={styles.routeInputText}>{routeStart ? `Start: ${routeStart.name || 'Selected starting location'}` : 'Tap map to select start point'}</Text>
            </Pressable>

            {routeStops.map((stop, index) => (
                <View key={stop.id} style={styles.routeStopRow}>
                  <Pressable
                      onPress={() => setActiveRouteField(stop.id)}
                      style={[styles.routeInput, styles.routeStopInput, activeRouteField === stop.id && styles.routeInputActive]}>
                    <View style={[styles.routeDot, { backgroundColor: '#9157a2' }]} />
                    <Text style={styles.routeInputText}>
                      {`Stop ${index + 1}: ${stop.point.name || 'Selected stop location'}`}
                    </Text>
                  </Pressable>
                  <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove stop ${index + 1}`}
                      onPress={() => removeStop(stop.id)}
                      style={styles.removeStopBtn}>
                    <X size={18} color="#758091" />
                  </Pressable>
                </View>
            ))}

            {travelMode === 'walk' && <Pressable accessibilityRole="button" accessibilityLabel="Add stop" onPress={addStop} style={styles.addStopBtn}>
              <Plus size={16} color="#0065EB" />
              <Text style={styles.addStopText}>Add stop</Text>
            </Pressable>}

            <Pressable onPress={() => setActiveRouteField('end')} style={[styles.routeInput, activeRouteField === 'end' && styles.routeInputActive]}>
              <View style={[styles.routeDot, { backgroundColor: '#d93838' }]} />
              <Text style={styles.routeInputText}>{routeEnd ? `Dest: ${routeEnd.name || 'Selected destination'}` : 'Tap map to select destination'}</Text>
            </Pressable>

            {travelMode === 'transit' && (
              <TransitPanel
                transit={transit}
                signedIn={Boolean(session)}
                hasStops={routeStops.length > 0}
                maxHeight={Math.max(160, windowHeight - 510 - routeStops.length * 56)}
                onSignIn={() => router.push('/login')}
                onWalk={() => setTravelMode('walk')}
              />
            )}

            {travelMode === 'walk' && <View style={styles.avoidDangerRow}>
              <ShieldAlert size={18} color="#d93838" />
              <Text style={styles.avoidDangerText}>Avoid dangerous zones</Text>
              <Switch
                accessibilityLabel="Avoid dangerous zones"
                value={avoidDanger}
                onValueChange={setAvoidDanger}
                trackColor={{ false: '#dce2e9', true: '#9b59b6' }}
                thumbColor="#ffffff"
              />
            </View>}

            {travelMode === 'walk' && routeError && (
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

              {travelMode === 'walk' && routeGeoJSON && (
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

        <View style={[styles.leftControlsOverlay, { bottom: searchPanelOffset }]}>
            {isNavigating && (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      audioMode === 'full' ? 'Audio directions: all. Switch to danger zone alerts only'
                        : audioMode === 'danger' ? 'Audio directions: danger zone alerts only. Switch to off'
                        : 'Audio directions: off. Switch to all directions'
                    }
                    style={styles.recenterNavBtn}
                    onPress={cycleAudioMode}>
                    {audioMode === 'full' ? <Volume2 size={22} color="#0065EB" />
                      : audioMode === 'danger' ? <Volume1 size={22} color="#0065EB" />
                      : <VolumeX size={22} color="#0065EB" />}
                </Pressable>
            )}
            {isNavigating && (
                <Pressable
                    accessibilityRole="button"
                    style={styles.pauseRouteBtn}
                    onPress={handlePauseAndSaveRoute}>
                    <Pause size={20} color="#ffffff" />
                </Pressable>
            )}
            <Pressable
                accessibilityRole="button"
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
                    <ActivityIndicator size="small" color="#0065EB" />
                ) : (
                    <LocateFixed size={22} color="#0065EB" />
                )}
            </Pressable>
        </View>

      <PoiFilters visible={filtersOpen} poiFilter={poiFilter} eventType={eventType}
        onClose={() => setFiltersOpen(false)} onChange={(poi, type) => {
          setPoiFilter(poi); setEventType(type); setSelectedPoi(null); mapEvents.clearSelection();
        }} />
      <View style={[styles.mapMenu, { top: Math.max(insets.top, 12) + 4 }]}>
        {!pickingForGroup && (
            <Pressable accessibilityRole="button" accessibilityLabel={menuOpen ? 'Close features menu' : 'Open features menu'}
                       accessibilityState={{ expanded: menuOpen }}
                       onPress={() => { dismissPopup(); setMenuOpen(open => !open); }}
                       style={styles.menuButton}>
              {menuOpen ? <X size={22} color="#0065EB" /> : <Menu size={22} color="#0065EB" />}
            </Pressable>
        )}
        {menuOpen && !pickingForGroup && <View style={styles.menuPanel}>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); setFiltersOpen(true); }} style={styles.menuItem}>
            <SlidersHorizontal size={20} color="#0065EB" /><Text style={styles.menuItemText}>Map filters{poiFilter.length > 0 || eventType !== 'all' ? ' • Active' : ''}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); setPoliceOpen(false); }} style={styles.menuItem}>
            <Compass size={20} color="#0065EB" /><Text style={styles.menuItemText}>Explore map</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {
            setMenuOpen(false);
            setMobileSearchExpanded(false);
            handlePoiSelect(null);
            mapEvents.clearSelection();
            setPoliceResults(null);
            setPoliceOpen(true);
          }} style={styles.menuItem}>
            <ShieldAlert size={20} color="#0065EB" /><Text style={styles.menuItemText}>Nearby police stations</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); router.push('/trip-plan'); }} style={styles.menuItem}>
            <Route size={20} color="#0065EB" /><Text style={styles.menuItemText}>Plan a trip</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); router.push('/journal'); }} style={styles.menuItem}>
            <BookOpen size={20} color="#0065EB" /><Text style={styles.menuItemText}>Private journal</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); router.push('/calendar'); }} style={styles.menuItem}>
            <CalendarDays size={20} color="#0065EB" /><Text style={styles.menuItemText}>Calendar</Text>
          </Pressable>
          <Pressable accessibilityRole="button"
            accessibilityLabel={unreadCount !== null
              ? `Inbox, ${unreadCount} unread notifications` : 'Inbox'}
            onPress={() => { setMenuOpen(false); router.push('/notifications'); }}
            style={styles.menuItem}>
            <Bell size={20} color="#0065EB" />
            <Text style={[styles.menuItemText, styles.inboxMenuText]}>Inbox</Text>
            {unreadCount !== null && <View style={[styles.inboxCountBadge,
              unreadCount === 0 && styles.inboxCountBadgeZero]}>
              <Text style={[styles.inboxCountText, unreadCount === 0 && styles.inboxCountTextZero]}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); router.push('/recommendations'); }} style={styles.menuItem}>
            <CloudSun size={20} color="#0065EB" /><Text style={styles.menuItemText}>Weather activities</Text>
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
            <MapIcon size={20} color="#0065EB" /><Text style={styles.menuItemText}>Route Search</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {
            setMenuOpen(false);
            setShowSavedRoutes(true);
          }} style={styles.menuItem}>
            <Route size={20} color="#0065EB" /><Text style={styles.menuItemText}>My Routes</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {
            setMenuOpen(false);
            // The map centre is the fallback position when location access is unavailable.
            router.push({ pathname: '/events', params: { lat: String(camera.center[1]), lng: String(camera.center[0]) } });
          }} style={styles.menuItem}>
            <CalendarDays size={20} color="#0065EB" /><Text style={styles.menuItemText}>Upcoming events</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Account"
                     onPress={() => { setMenuOpen(false); router.push('/account'); }} style={styles.menuItem}>
            <UserRound size={20} color="#0065EB" />
            <Text style={styles.menuItemText}>Account</Text>
          </Pressable>
        </View>}
      </View>

      {showPopup && unreadCount !== null && unreadCount > 0
        && !menuOpen && !routeMode && !isNavigating && (
        <MapInboxNotice
          count={unreadCount}
          top={Math.max(insets.top, 12) + 68}
          onDismiss={dismissPopup}
          onOpen={() => { dismissPopup(); router.push('/notifications'); }}
        />
      )}

      {policeOpen && <View style={[styles.policePanel, { bottom: searchPanelOffset + 12, display: selectedPoi ? 'none' : 'flex' }]}>
        <NearbyPolicePanel maxHeight={Math.max(240, Math.min(320, windowHeight * 0.4))}
          onResults={handlePoliceResults}
          onSelect={station => {
            const poi = policePoi(station);
            handlePoiSelect(poi, poi.coordinates);
            map.current?.goTo({ center: [station.longitude, station.latitude], zoom: 15 });
          }}
          onClose={() => setPoliceOpen(false)} />
      </View>}

      <View style={[styles.tools, { top: Math.max(insets.top, 12) + 4 + (pickingForGroup ? 56 : 0) }]}>
        <Tool label="Zoom in" icon={Plus} disabled={!style || loading} onPress={() => map.current?.zoomBy(1)} />
        <Tool label="Zoom out" icon={Minus} disabled={!style || loading} onPress={() => map.current?.zoomBy(-1)} />
        <Tool label="Reset north" icon={Compass} disabled={!style || loading} onPress={() => map.current?.resetNorth()} />
      </View>
      {displayedError && <View style={styles.error}><Text accessibilityRole="alert" style={styles.errorText}>{displayedError}</Text>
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
          compactSearchLayout && !mobileSearchExpanded && {
            paddingBottom: Math.max(insets.bottom, 4) + SEARCH_HANDLE_HEIGHT + 4,
          },
        ]}>

      {pickingForGroup ? (
          <View style={styles.pickingFooter}>
            <View style={styles.pickingFooterTexts}>
              <Text numberOfLines={1} style={styles.pickingFooterTitle}>{selectedPoi.name}</Text>
              {selectedPoi.category ? <Text numberOfLines={1} style={styles.pickingFooterDesc}>{selectedPoi.category}</Text> : null}
            </View>
            <View style={styles.pickingFooterActions}>
              <Pressable onPress={() => {
                setSelectedPoi(null);
                setSearchedLocation(null);
                setCoordinateError(null);
                setPoiResults([]);
                setCoordinateQuery('');
                mapEvents.clearSelection();
              }} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => {
                const destCoords = selectedPoi.coordinates || searchedLocation || camera.center;
                const locData = JSON.stringify({
                  lat: destCoords[1],
                  lng: destCoords[0],
                  title: selectedPoi.name,
                  desc: selectedPoi.category || 'Map Location'
                });
                router.push({
                  pathname: '/trip-groups',
                  params: { groupId: pickingForGroup, tab: 'chat', pendingLocation: locData }
                });
                setSelectedPoi(null);
                setSearchedLocation(null);
                setCoordinateError(null);
                setPoiResults([]);
                setCoordinateQuery('');
                mapEvents.clearSelection();
              }} style={[styles.confirmButton, { backgroundColor: '#0065EB' }]}>
                <Text style={styles.confirmText}>Select</Text>
              </Pressable>
            </View>
          </View>
      ) : (
          <View style={{ flex: 1 }}>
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
                <Tool label="Share" icon={Share2} onPress={() => {
                  const destCoords = selectedPoi.coordinates || searchedLocation || camera.center;
                  const locData = JSON.stringify({
                    lat: destCoords[1],
                    lng: destCoords[0],
                    title: selectedPoi.name,
                    desc: selectedPoi.category || 'Map Location'
                  });
                  router.push({
                    pathname: '/trip-groups',
                    params: { pendingLocation: locData }
                  });
                  setSelectedPoi(null);
                  setSearchedLocation(null);
                  setCoordinateError(null);
                  setPoiResults([]);
                  setCoordinateQuery('');
                  mapEvents.clearSelection();
                }} />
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
              <PoiDetails key={`details:${selectedPoi.id}`} poiId={selectedPoi.id} />
              {!!selectedPoi.sources && <Text style={styles.poiMetadata}>{selectedPoi.sources}</Text>}
              {!!selectedPoi.attribution && <Text style={styles.poiMetadata}>{selectedPoi.attribution}</Text>}
              {!!selectedPoi.licenses && <Text style={styles.poiMetadata}>{selectedPoi.licenses}</Text>}
              {canHavePhotos(selectedPoi.id) && <PoiPhotos key={selectedPoi.id} poiId={selectedPoi.id} poiName={selectedPoi.name} />}
            </ScrollView>
          </View>
      )}
    </View>}

    {commentsPoi && <PoiCommentsSheet key={`${commentsPoi.id}-${session?.user.id ?? 'guest'}`} poi={commentsPoi} onClose={() => setCommentsPoi(null)} />}

    <View style={[styles.searchArea, compactSearchLayout ? styles.searchAreaCompact : null,
      compactSearchLayout && mobileSearchExpanded ? styles.searchAreaExpanded : null, compactSearchLayout ? {
        bottom: mobileSearchExpanded ? 0 : Math.max(insets.bottom, 4),
        maxHeight: Math.max(180, Math.min(440, windowHeight - Math.max(insets.top, 12) - 30)),
        paddingBottom: mobileSearchExpanded ? Math.max(insets.bottom, 8) : undefined,
      } : { top: Math.max(insets.top, 12) + 1 + (pickingForGroup ? 56 : 0) }]}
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
            <Search size={19} color="#0065EB" style={styles.searchIcon} />
            <TextInput
                accessibilityLabel="Search coordinates or places"
                accessibilityHint="Enter latitude and longitude, or a place name, then press Enter"
                value={coordinateQuery}
                onChangeText={value => { setCoordinateQuery(value); setCoordinateError(null); setPoiResults([]); }}
                onSubmitEditing={searchCoordinates}
                onFocus={searchHistory.show}
                onBlur={searchHistory.hide}
                placeholder="Search places or coordinates"
                placeholderTextColor="#8491a2"
                returnKeyType="search"
                editable
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.searchInput}
            />
            {searchingPoi ? <ActivityIndicator size="small" color="#0065EB" style={styles.searchSpinner} /> : (searchedLocation || coordinateQuery.length > 0) && <Pressable
                accessibilityRole="button"
                accessibilityLabel={searchedLocation ? 'Clear search and remove map marker' : 'Clear search'}
                onPress={() => {
                  setSearchedLocation(null);
                  setCoordinateQuery('');
                  setPoiResults([]);
                  setCoordinateError(null);
                  setSelectedPoi(null);
                  mapEvents.clearSelection();
                }}
                style={styles.clearMarkerButton}
            ><X size={20} color="#0065EB" /></Pressable>}
          </View>
          {showPlanTripLink && <Pressable
              accessibilityRole="button"
              accessibilityLabel="Plan a trip"
              onPress={() => { if (compactSearchLayout) setMobileSearchExpanded(false); router.push('/trip-plan'); }}
              style={[styles.planTripSearchLink, !compactSearchLayout && styles.planTripSearchLinkJoined]}
          >
            <View style={styles.planTripSearchIcon}><Route size={20} color="#0065EB" /></View>
            <Text style={styles.planTripSearchText}>Plan a trip</Text>
            <Plus size={23} color="#0065EB" />
          </Pressable>}
          {searchHistory.isOpen && !coordinateQuery.trim() && poiResults.length === 0 && <SearchHistoryPanel
              history={searchHistory.history}
              onSelectSearch={selectRecentSearch}
              onSelectView={selectPoiResult}
              onClearSearches={searchHistory.clearSearches}
              onClearViews={searchHistory.clearViews}
          />}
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
                <MapPin size={17} color="#0065EB" />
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

    {!selectedPoi && !pickingForGroup && (
        <>
          <View style={[styles.bottomOverlayArea, { bottom: screenBottomOffset }]}>
            {isSelectingLocation ? (
                <View style={styles.actionButtonsRow}>
                  <Pressable style={styles.cancelButton} onPress={() => setIsSelectingLocation(false)}><Text style={styles.cancelText}>Cancel</Text></Pressable>
                  <Pressable style={styles.confirmButton} onPress={handleConfirmLocation}><Text style={styles.confirmText}>Confirm Location</Text></Pressable>
                </View>
            ) : (<DangerousZoneButton onPress={handleReportPress} />)}
          </View>

          <View style={[styles.coordinateBadge, { bottom: Math.max(insets.bottom, 12) + 10 }]}>
            <MapPin size={13} color="#0065EB" />
            <Text style={styles.coordinates}>{camera.center[1].toFixed(4)}, {camera.center[0].toFixed(4)} · z{camera.zoom.toFixed(1)}</Text>
            {locating && <ActivityIndicator size="small" color="#0065EB" accessibilityLabel="Finding your location" />}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share this map location"
                onPress={() => {
                  const locData = JSON.stringify({
                    lat: camera.center[1],
                    lng: camera.center[0],
                    title: 'Pinned Location',
                    desc: `Lat: ${camera.center[1].toFixed(5)}, Lng: ${camera.center[0].toFixed(5)}`
                  });
                  router.push({
                    pathname: '/trip-groups',
                    params: { pendingLocation: locData }
                  });
                  setSearchedLocation(null);
                  setCoordinateQuery('');
                  setCoordinateError(null);
                  setSelectedPoi(null);
                }}
                style={{ paddingHorizontal: 8, marginLeft: 4, borderLeftWidth: 1, borderLeftColor: '#E4EAF2' }}
            >
              <Share2 size={16} color="#0065EB" />
            </Pressable>
          </View>
        </>
    )}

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
    <SavedRoutesModal
        visible={showSavedRoutes}
        onClose={() => setShowSavedRoutes(false)}
        onSelectRoute={handleResumeSavedRoute}
    />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff' },
  mapMenu: { position: 'absolute', left: 12, top: 16, zIndex: 5, alignItems: 'flex-start' },
  menuButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dce2e9', elevation: 4, shadowColor: '#14243f', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  menuPanel: { width: 242, marginTop: 8, padding: 7, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dce2e9', gap: 2, elevation: 5, shadowColor: '#14243f', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  menuItem: { minHeight: 46, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13 },
  menuItemText: { color: '#263241', fontSize: 15, fontWeight: '700' },
  inboxMenuText: { flex: 1 },
  inboxCountBadge: { minWidth: 27, height: 25, borderRadius: 13, paddingHorizontal: 6,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#0065EB' },
  inboxCountText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  inboxCountBadgeZero: { backgroundColor: '#E9EDF2' },
  inboxCountTextZero: { color: '#586779' },
  map: { flex: 1, position: 'relative', backgroundColor: '#edf0f3', overflow: 'hidden' },
  policePanel: { position: 'absolute', left: 12, right: 64, maxWidth: 400, zIndex: 4 },
  tools: { position: 'absolute', right: 12, top: 16, gap: 8 },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: '#dce2e9', backgroundColor: '#ffffff' },
  dim: { opacity: 0.55 },
  tooltip: { position: 'absolute', right: 52, backgroundColor: '#ffffff', color: '#363d47', padding: 8, borderRadius: 4, width: 110, fontSize: 12, borderWidth: 1, borderColor: '#dce2e9' },
  loading: { position: 'absolute', top: 18, left: 76, backgroundColor: '#ffffff', padding: 12, borderRadius: 6 },
  error: { position: 'absolute', left: 12, right: 12, bottom: 44, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ff0000', borderRadius: 6 },
  errorText: { flex: 1, color: '#a60000', fontSize: 14 },
  poiDetails: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: '#dce2e9', backgroundColor: '#ffffff' },
  poiHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  poiName: { flex: 1, fontSize: 18, fontWeight: '600', color: '#363d47' },
  poiPager: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  poiPagerButton: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: '#dce2e9', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
  poiPagerArrow: { color: '#0065EB', fontSize: 24, lineHeight: 26, marginTop: -2 },
  poiPagerCount: { minWidth: 38, textAlign: 'center', color: '#626b78', fontSize: 12, fontWeight: '600' },
  poiDescription: { maxHeight: 110 },
  poiCategory: { color: '#0065EB', fontSize: 14, marginBottom: 6, textTransform: 'capitalize' },
  poiMetadata: { color: '#626b78', fontSize: 12, lineHeight: 18 },
  coordinateBadge: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18, backgroundColor: '#fff',
    borderWidth: 1, borderColor: '#dce2e9', elevation: 4, shadowColor: '#14243f', shadowOpacity: 0.14,
    shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  coordinates: { color: '#263241', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  centerPin: { position: 'absolute', top: '50%', left: '50%', marginLeft: -21, marginTop: -42, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  bottomOverlayArea: { position: 'absolute', right: 20, zIndex: 100, alignItems: 'flex-end' },
  actionButtonsRow: { flexDirection: 'row', gap: 12 },
  confirmButton: { backgroundColor: '#d93838', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 30, elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },
  confirmText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  cancelButton: { backgroundColor: '#fff', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 30, elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },
  cancelText: { color: '#363d47', fontWeight: '700', fontSize: 15 },
  infoCard: { position: 'absolute', bottom: 150, left: 20, right: 20, backgroundColor: '#ffffff', padding: 16, borderRadius: 12, elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, zIndex: 110 },
  infoCardTitle: { fontWeight: '700', fontSize: 16, color: '#d93838', marginBottom: 8 },
  infoCardText: { color: '#363d47', fontSize: 14 },
  closeInfoButton: { marginTop: 12, paddingVertical: 8 },
  closeInfoText: { color: '#0065EB', fontWeight: '600', fontSize: 14 },
  searchArea: { position: 'absolute', left: 70, right: 70, zIndex: 20 },
  searchAreaCompact: { left: 12, right: 12 },
  searchAreaExpanded: { left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 8, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#d8e0ea', elevation: 8, shadowColor: '#14243f', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
  desktopSearchGroup: { borderRadius: 16, borderWidth: 1, borderColor: '#d8e0ea', backgroundColor: '#ffffff', overflow: 'hidden' },
  mobileSearchHandle: { height: SEARCH_HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  mobileSearchHandleExpanded: { height: 20 },
  mobileSearchHandleTarget: { width: 90, height: SEARCH_HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  mobileSearchHandleTargetExpanded: { height: 20 },
  mobileSearchHandleCollapsed: { justifyContent: 'flex-end', paddingBottom: 1 },
  mobileSearchGrip: { width: 78, height: 5, borderRadius: 3, backgroundColor: '#aab5c2' },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#d8e0ea', paddingHorizontal: 15, minHeight: 54, elevation: 5, shadowColor: '#14243f', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  searchRowJoinedTop: { borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#d8e0ea', borderRadius: 0, elevation: 0, shadowOpacity: 0 },
  planTripSearchLink: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: '#d8e0ea', backgroundColor: '#ffffff' },
  planTripSearchLinkJoined: { marginTop: 0, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: '#d8e0ea', borderRadius: 0 },
  planTripSearchIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: '#eaf2ff' },
  planTripSearchText: { flex: 1, color: '#0065EB', fontSize: 15, fontWeight: '500' },
  searchIcon: { marginRight: 11, flexShrink: 0 },
  searchInput: { flex: 1, flexShrink: 1, minWidth: 0, height: 52, color: '#263241', fontSize: 15 },
  searchSpinner: { marginLeft: 8 },
  clearMarkerButton: { width: 32, height: 32, flexShrink: 0, marginLeft: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#f1f5f9' },
  poiResults: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#d8e0ea', marginTop: 8, paddingTop: 5, maxHeight: 280, overflow: 'hidden', elevation: 8, shadowColor: '#14243f', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
  poiResultsJoined: { marginTop: 0, borderWidth: 0, borderRadius: 0, elevation: 0, shadowOpacity: 0 },
  poiResultsList: { flexShrink: 1, maxHeight: 230 },
  poiResult: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, gap: 11 },
  poiResultBorder: { borderTopWidth: 1, borderTopColor: '#edf0f3' },
  poiResultText: { flex: 1, minWidth: 0 },
  poiResultName: { fontSize: 15, fontWeight: '600', color: '#263241' },
  poiResultDetail: { fontSize: 13, color: '#758091', marginTop: 2 },
  poiAttribution: { fontSize: 10, color: '#8793a2', textAlign: 'center', paddingHorizontal: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#edf0f3' },
  coordinateError: { backgroundColor: '#ffe5e5', color: '#a60000', padding: 10, borderRadius: 8, marginTop: 6, fontSize: 13, borderWidth: 1, borderColor: '#ff0000' },
  routeOverlay: {
    position: 'absolute',
    left: 12,
    width: 300,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    elevation: 6,
    shadowColor: '#14243f',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 100
  },

  routeError: { backgroundColor: '#ffe5e5', borderWidth: 1, borderColor: '#ff0000', borderRadius: 10, padding: 10, marginBottom: 6, gap: 2 },
  routeErrorTitle: { fontSize: 13, fontWeight: '700', color: '#a60000' },
  routeErrorText: { fontSize: 13, color: '#a60000' },
  routeErrorHint: { fontSize: 12, color: '#626b78', marginTop: 4 },

  avoidDangerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, marginBottom: 6 },
  avoidDangerText: { flex: 1, fontSize: 14, color: '#363d47' },
  routeOverlayTitle: { fontSize: 16, fontWeight: '700', color: '#263241', marginBottom: 12 },
  routeInput: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderColor: '#dce2e9', borderRadius: 10, marginBottom: 10, backgroundColor: '#f9f9fb' },
  routeStopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  routeStopInput: { flex: 1, marginBottom: 0 },
  removeStopBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  addStopBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 4, marginBottom: 10 },
  addStopText: { color: '#0065EB', fontWeight: '600', fontSize: 14 },
  routeInputActive: { borderColor: '#9b59b6', backgroundColor: '#fdfaee' },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeInputText: { fontSize: 14, color: '#363d47', flex: 1 },
  routeActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  routeCloseBtn: { paddingVertical: 10, paddingHorizontal: 12 },
  routeCloseText: { color: '#758091', fontWeight: '600', fontSize: 15 },
  routeStartBtn: { backgroundColor: '#9b59b6', paddingVertical: 10, paddingHorizontal: 24, borderRadius: 20, elevation: 2 },
  routeStartText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  leftControlsOverlay: { position: 'absolute', left: 20, alignItems: 'center', zIndex: 100, gap: 12 },
  recenterNavBtn: { backgroundColor: '#ffffff', width: 48, height: 48, borderRadius: 6, borderWidth: 1, borderColor: '#dce2e9', alignItems: 'center', justifyContent: 'center', elevation: 6},
  pauseRouteBtn: { backgroundColor: '#9b59b6', width: 48, height: 48, borderRadius: 6, borderWidth: 1, borderColor: '#dce2e9', alignItems: 'center', justifyContent: 'center', elevation: 6},
  audioSignInHint: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#ffffff', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: '#dce2e9', elevation: 4, shadowColor: '#14243f', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.14, shadowRadius: 6, zIndex: 100 },
  audioSignInHintText: { color: '#0065EB', fontWeight: '600', fontSize: 13 },
  arrivalAlertContainer: { position: 'absolute', top: 120, alignSelf: 'center', backgroundColor: '#4C9F54', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24, elevation: 6, shadowColor: '#14243f', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, zIndex: 101 },
  arrivalAlertText: { color: '#ffffff', fontWeight: '700', fontSize: 16 },
  calculateRouteBtn: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#0065EB', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, marginTop: 12,},
  calculateRouteBtnText: {color: '#ffffff', fontWeight: '600', fontSize: 15,},
  pickingBanner: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#EAF3FF', paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', zIndex: 50, borderBottomWidth: 1, borderBottomColor: '#B5D1FA', elevation: 5 },
  pickingBackBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 12, marginRight: 12 },
  pickingBannerText: { flex: 1, color: BLUE, fontSize: 16, fontWeight: '700' },
  pickingFooter: { position: 'absolute', left: 16, right: 16, bottom: 24, backgroundColor: '#fff', borderRadius: 16, padding: 12, elevation: 8, shadowColor: '#14243f', shadowOpacity: 0.2, shadowRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pickingFooterTexts: { flex: 1 },
  pickingFooterTitle: { fontSize: 16, fontWeight: '700', color: '#202632' },
  pickingFooterDesc: { fontSize: 13, color: '#65758B', marginTop: 2 },
  pickingFooterActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
