import { environment } from '../../config/environment';
import { ApiError } from '../../login/api/http';
import { authenticatedFetch } from '../../login/api/session';

export interface CitySuggestion {
  name: string;
  country: string;
  countryCode: string;
  lookupName: string;
  latitude: number | null;
  longitude: number | null;
}

export interface Airport {
  id: number;
  name: string;
  iataCode: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  matchType: 'CITY' | 'NEARBY';
  distanceKm: number;
}

export interface PlaceRecommendation {
  name: string;
  category: string | null;
  address: string | null;
  description: string | null;
  rating: number | null;
  reviews: number | null;
  latitude: number | null;
  longitude: number | null;
  mapsUrl: string;
  imageUrl: string | null;
  websiteUrl: string | null;
}

export interface PlaceRecommendationPage {
  items: PlaceRecommendation[];
  nextPage: number | null;
}

export interface SafetyAdvisorySource {
  agency: string | null;
  level: number | null;
  summary: string | null;
  url: string | null;
  updatedAt: string | null;
}

export interface SafetyAdvisory {
  maxLevel: number | null;
  summary: string | null;
  sources: SafetyAdvisorySource[];
}

export interface SafetyAlert {
  id: number | null;
  type: string | null;
  severity: string | null;
  location: string | null;
  description: string | null;
  eventDate: string | null;
  source: string | null;
  distanceKm: number;
}

export interface SafetyConflict {
  id: number | null;
  severity: string | null;
  location: string | null;
  description: string | null;
  eventDate: string | null;
  sourceUrl: string | null;
  distanceKm: number;
}

export interface DestinationSafety {
  city: string;
  country: string;
  countryCode: string;
  nearbyRadiusKm: number;
  checkedAt: string;
  advisory: SafetyAdvisory | null;
  alerts: SafetyAlert[];
  conflicts: SafetyConflict[];
  alertsPartial: boolean;
  conflictsPartial: boolean;
}

export interface WeatherDay {
  date: string;
  weatherCode: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  precipitationProbabilityPercent: number | null;
  precipitationMm: number | null;
  windSpeedMaxKmh: number | null;
}

export interface DestinationWeather {
  city: string;
  country: string;
  countryCode: string;
  timezone: string;
  days: WeatherDay[];
}

export interface HistoricalWeatherDay {
  date: string;
  weatherCode: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  precipitationMm: number | null;
  windSpeedMaxKmh: number | null;
}

export interface HistoricalWeatherYear {
  year: number;
  startDate: string;
  endDate: string;
  days: HistoricalWeatherDay[];
}

export interface HistoricalWeather {
  city: string;
  country: string;
  countryCode: string;
  timezone: string;
  checkInDate: string;
  stayingNights: number;
  years: HistoricalWeatherYear[];
}

export interface HotlineNumber {
  value: string;
  type: 'voice' | 'sms' | 'text' | 'short_code';
}

export interface CountryHotline {
  id: string;
  name: string | null;
  organization: string | null;
  category: string | null;
  generalEmergency: boolean;
  numbers: HotlineNumber[];
  lastVerified: string | null;
  verificationStatus: string | null;
  scope: string | null;
  geography: string | null;
  hours: string | null;
  cost: string | null;
  target: string | null;
  languages: string[] | null;
  website: string | null;
  chatUrl: string | null;
  email: string | null;
  notes: string | null;
  sourceLinks: string[] | null;
  source: string;
  datasetVersion: string;
}

export interface CountryHotlines {
  countryCode: string;
  hotlines: CountryHotline[];
}

export interface NewsArticle {
  id: string | null;
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  author: string | null;
  language: string | null;
  categories: string[];
  publishedAt: string | null;
}

export type PlaceCategory = 'attractions' | 'restaurants' | 'museums' | 'coffee-shops';

export type TicketOption = 'ROUND_TRIP' | 'TWO_ONE_WAY';

export interface FlightSegment {
  departureAirport: string;
  departureTime: string;
  arrivalAirport: string;
  arrivalTime: string;
  flightNumber: string;
  airline: string;
}

export interface FlightItinerary {
  ticketOption: TicketOption;
  currency: string;
  totalPrice: number;
  outbound: FlightSegment[];
  returning: FlightSegment[];
  viewUrls: string[];
}

export interface FlightSearchInput {
  originAirport: string;
  destinationCity: string;
  countryCode: string;
  budget: number;
  departureFrom: string;
  departureUntil: string;
  stayingNights: number;
  ticketOption: TicketOption;
  adults: number;
}

export interface TrainSearchInput {
  originCity: string;
  originCountryCode: string;
  destinationCity: string;
  countryCode: string;
  budget: number;
  departureFrom: string;
  departureUntil: string;
  stayingNights: number;
  ticketOption: TicketOption;
  adults: number;
}

export interface TrainStop {
  positionId: number;
  name: string | null;
  city: string | null;
  countryCode: string | null;
}

export interface TrainTransfer {
  type: string | null;
  afterLeg: number | null;
  durationMinutes: number | null;
  fromStop: TrainStop | null;
  toStop: TrainStop | null;
}

export interface TrainLeg {
  mode: string | null;
  company: string | null;
  lineNumber: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  departureZone: string | null;
  arrivalZone: string | null;
  durationMinutes: number | null;
}

export interface TrainJourney {
  departureStation: string | null;
  arrivalStation: string | null;
  departureCity: string | null;
  arrivalCity: string | null;
  departureCountryCode: string | null;
  arrivalCountryCode: string | null;
  departureTime: string;
  arrivalTime: string;
  carrier: string | null;
  carrierLogoUrl: string | null;
  durationMinutes: number | null;
  stops: number | null;
  ticketsLeft: number | null;
  splitTicket: boolean | null;
  legs: TrainLeg[];
  transfers: TrainTransfer[];
}

export interface TrainItinerary {
  ticketOption: TicketOption;
  currency: string;
  totalPrice: number;
  outbound: TrainJourney;
  returning: TrainJourney;
  source: 'OMIO' | 'BILO';
  originalTotalPrice: number | null;
  originalCurrency: string | null;
  estimatedFare: boolean | null;
  partialCatalog: boolean | null;
  outboundUrl: string | null;
  returnUrl: string | null;
}

export interface BusSearchInput {
  originCity: string;
  originCountryCode: string;
  destinationCity: string;
  countryCode: string;
  budget: number;
  departureFrom: string;
  departureUntil: string;
  stayingNights: number;
  ticketOption: TicketOption;
  adults: number;
}

export interface BusLeg {
  mode: string | null;
  company: string | null;
  lineNumber: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  departureZone: string | null;
  arrivalZone: string | null;
  durationMinutes: number | null;
}

export interface BusTransfer {
  type: string | null;
  afterLeg: number | null;
  durationMinutes: number | null;
  fromStop: BusStop | null;
  toStop: BusStop | null;
}

export interface BusStop {
  positionId: number;
  name: string | null;
  city: string | null;
  countryCode: string | null;
}

export interface BusJourney {
  departureStation: string | null;
  arrivalStation: string | null;
  departureCity: string | null;
  arrivalCity: string | null;
  departureCountryCode: string | null;
  arrivalCountryCode: string | null;
  departureTime: string;
  arrivalTime: string;
  carrier: string | null;
  carrierLogoUrl: string | null;
  durationMinutes: number | null;
  stops: number | null;
  ticketsLeft: number | null;
  splitTicket: boolean | null;
  legs: BusLeg[];
  transfers: BusTransfer[];
}

export interface BusItinerary {
  ticketOption: TicketOption;
  currency: string;
  totalPrice: number;
  outbound: BusJourney;
  returning: BusJourney;
}

export interface AccommodationSearchInput {
  destinationCity: string;
  countryCode: string;
  checkInDate: string;
  stayingNights: number;
  budget: number;
  adults: number;
  propertyTypes: AccommodationPropertyType[];
  minimumGuestRating: AccommodationGuestRating | null;
  amenities: AccommodationAmenity[];
  sortOrder: AccommodationSortOrder;
}

export type AccommodationPropertyType =
  | 'BEACH_HOTEL' | 'BOUTIQUE_HOTEL' | 'HOSTEL' | 'INN' | 'MOTEL'
  | 'RESORT' | 'SPA_HOTEL' | 'BED_AND_BREAKFAST' | 'OTHER'
  | 'APARTMENT_HOTEL' | 'MINSHUKU' | 'JAPANESE_BUSINESS_HOTEL' | 'RYOKAN';

export type AccommodationGuestRating = 'AT_LEAST_3_5' | 'AT_LEAST_4_0' | 'AT_LEAST_4_5';

export type AccommodationSortOrder = 'LOWEST_PRICE' | 'HIGHEST_RATING' | 'MOST_REVIEWED';

export type AccommodationAmenity =
  | 'FREE_PARKING' | 'PARKING' | 'INDOOR_POOL' | 'OUTDOOR_POOL' | 'POOL'
  | 'FITNESS_CENTER' | 'RESTAURANT' | 'FREE_BREAKFAST' | 'SPA'
  | 'BEACH_ACCESS' | 'CHILD_FRIENDLY' | 'BAR' | 'PET_FRIENDLY'
  | 'ROOM_SERVICE' | 'FREE_WIFI' | 'AIR_CONDITIONED'
  | 'ALL_INCLUSIVE_AVAILABLE' | 'WHEELCHAIR_ACCESSIBLE' | 'EV_CHARGER';

export interface AccommodationBookingOption {
  source: string;
  totalPrice: number;
  currency: string;
  bookingUrl: string;
}

export interface AccommodationOffer {
  name: string;
  propertyType: string | null;
  totalPrice: number;
  currency: string;
  checkInDate: string;
  checkOutDate: string;
  propertyWebsiteUrl: string | null;
  description: string | null;
  address: string | null;
  overallRating: number | null;
  reviews: number | null;
  amenities: string[];
  roomTypes: string[];
  bookingOptions: AccommodationBookingOption[];
}

export interface SaveTripPlanInput {
  title: string;
  description: string | null;
  transportMode: 'PLANE' | 'BUS' | 'TRAIN';
  originAirport: string | null;
  departureCity: string;
  departureCountryCode: string;
  destinationCity: string;
  countryCode: string;
  departureFrom: string;
  departureUntil: string;
  stayingNights: number;
  ticketOption: TicketOption;
  transportBudget: number;
  accommodationBudget: number;
  accommodationPropertyTypes: AccommodationPropertyType[];
  accommodationMinimumGuestRating: AccommodationGuestRating | null;
  accommodationAmenities: AccommodationAmenity[];
  accommodationSortOrder: AccommodationSortOrder;
  adults: number;
}

export interface SavedTripPlan {
  id: string;
  groupId: string | null;
  title: string;
  description: string | null;
  transportMode: 'PLANE' | 'BUS' | 'TRAIN';
  originAirport: string | null;
  departureCity: string;
  departureCountryCode: string;
  destinationCity: string;
  countryCode: string;
  departureFrom: string;
  departureUntil: string;
  stayingNights: number;
  adults: number;
  ticketOption: TicketOption;
  transportBudget: number;
  accommodationBudget: number;
  accommodationPropertyTypes: AccommodationPropertyType[];
  accommodationMinimumGuestRating: AccommodationGuestRating | null;
  accommodationAmenities: AccommodationAmenity[];
  accommodationSortOrder: AccommodationSortOrder;
  current: boolean;
  createdAt: string;
}

async function send<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!environment.apiBaseUrl) {
    throw new Error('The trip planner is not configured yet.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await authenticatedFetch(`${environment.apiBaseUrl}${path}`, {
      ...init,
      signal: controller.signal,
    });

    if (response.status === 401) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null) as { detail?: string } | null;
      throw new Error(problem?.detail || 'The request could not be completed. Please try again.');
    }

    return await response.json() as T;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (controller.signal.aborted) {
      throw new Error('The request took too long. Please try again.');
    }
    if (error instanceof TypeError) {
      throw new Error('Could not reach WalkAround. Check your connection.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function searchCities(city: string): Promise<CitySuggestion[]> {
  return send(`/api/trip-plans/cities?city=${encodeURIComponent(city.trim())}`);
}

export function getCityAirports(city: CitySuggestion): Promise<Airport[]> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  return send(`/api/trip-plans/cities/${name}/airports?countryCode=${country}`);
}

export function getPlaceRecommendations(
  city: CitySuggestion, category: PlaceCategory, page = 0,
): Promise<PlaceRecommendationPage> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  return send(`/api/trip-plans/cities/${name}/${category}?countryCode=${country}&page=${page}`);
}

export function getDestinationSafety(city: CitySuggestion): Promise<DestinationSafety> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  return send(`/api/trip-plans/cities/${name}/safety?countryCode=${country}`);
}

export function getDestinationWeather(city: CitySuggestion): Promise<DestinationWeather> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  return send(`/api/trip-plans/cities/${name}/weather?countryCode=${country}`);
}

export function getHistoricalWeather(
  city: CitySuggestion, checkInDate: string, stayingNights: number,
): Promise<HistoricalWeather> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  const date = encodeURIComponent(checkInDate);
  return send(`/api/trip-plans/cities/${name}/historical-weather?countryCode=${country}&checkInDate=${date}&stayingNights=${stayingNights}`);
}

export function getCountryHotlines(countryCode: string): Promise<CountryHotlines> {
  return send(`/api/trip-plans/countries/${encodeURIComponent(countryCode)}/hotlines`);
}

export function getCityNews(city: CitySuggestion): Promise<NewsArticle[]> {
  const name = encodeURIComponent(city.lookupName || city.name);
  const country = encodeURIComponent(city.countryCode);
  return send(`/api/trip-plans/cities/${name}/news?countryCode=${country}`);
}

export function searchFlights(input: FlightSearchInput): Promise<FlightItinerary[]> {
  return send('/api/trip-plans/flight-searches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function searchTrains(input: TrainSearchInput): Promise<TrainItinerary[]> {
  return send('/api/trip-plans/train-searches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function searchBuses(input: BusSearchInput): Promise<BusItinerary[]> {
  return send('/api/trip-plans/bus-searches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function searchAccommodations(input: AccommodationSearchInput): Promise<AccommodationOffer[]> {
  return send('/api/trip-plans/accommodation-searches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function saveTripPlan(input: SaveTripPlanInput, groupId?: string): Promise<SavedTripPlan> {
  const path = groupId ? `/api/trip-plan-groups/${encodeURIComponent(groupId)}/plans` : '/api/trip-plans';
  return send(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}
