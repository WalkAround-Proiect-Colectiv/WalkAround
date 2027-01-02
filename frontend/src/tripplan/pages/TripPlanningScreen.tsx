import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft, ArrowRight, BedDouble, BookmarkCheck, BookmarkPlus, CalendarDays, Check, Compass, ExternalLink, MapPin,
  BusFront, Plane, Search, Sparkles, Ticket, TrainFront, UsersRound, Wallet,
} from 'lucide-react-native';
import { type CreatedTripGroup } from '../api/tripGroups';
import CalendarPicker from '../components/CalendarPicker';
import GroupPicture from '../components/GroupPicture';
import AccommodationOfferCard from '../components/AccommodationOfferCard';
import AccommodationPropertyTypePicker from '../components/AccommodationPropertyTypePicker';
import AccommodationGuestRatingPicker from '../components/AccommodationGuestRatingPicker';
import AccommodationAmenityPicker from '../components/AccommodationAmenityPicker';
import AccommodationSortOrderPicker from '../components/AccommodationSortOrderPicker';
import PlaceRecommendationCard from '../components/PlaceRecommendationCard';
import DestinationEventsSection from '../components/DestinationEventsSection';
import SafetyInformationCard from '../components/SafetyInformationCard';
import CountryHotlinesCard from '../components/CountryHotlinesCard';
import DestinationNewsCard from '../components/DestinationNewsCard';
import DestinationWeatherCard from '../components/DestinationWeatherCard';
import TrainTicketCard from '../components/TrainTicketCard';
import BusTicketCard from '../components/BusTicketCard';
import {
  getCityAirports, getCityNews, getCountryHotlines, getDestinationSafety, getDestinationWeather,
  getHistoricalWeather, getPlaceRecommendations, saveTripPlan,
  searchAccommodations, searchBuses, searchCities, searchFlights, searchTrains,
  type AccommodationAmenity, type AccommodationGuestRating, type AccommodationOffer,
  type AccommodationPropertyType, type AccommodationSortOrder, type Airport, type BusItinerary,
  type CitySuggestion, type FlightItinerary, type FlightSegment,
  type CountryHotlines, type DestinationSafety, type DestinationWeather, type HistoricalWeather,
  type NewsArticle,
  type PlaceCategory, type PlaceRecommendationPage,
  type SavedTripPlan, type TicketOption, type TrainItinerary,
} from '../api/tripPlanning';

const BLUE = '#0065EB';
const PURPLE = '#23012C';
const INK = '#202632';

const PLACE_CATEGORIES: { id: PlaceCategory; label: string }[] = [
  { id: 'attractions', label: 'Tourist attractions' },
  { id: 'restaurants', label: 'Restaurants' },
  { id: 'museums', label: 'Museums' },
  { id: 'coffee-shops', label: 'Coffee shops' },
];

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function CityPicker({
  label, hint, selected, onSelect, onChange,
}: {
  label: string;
  hint: string;
  selected: CitySuggestion | null;
  onSelect(city: CitySuggestion): void;
  onChange(): void;
}) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CitySuggestion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchId = useRef(0);

  async function searchCity(value = query) {
    const name = value.trim();
    if (name.length < 2) {
      setError('Enter at least two letters to search.');
      return;
    }

    const id = ++searchId.current;
    setBusy(true);
    setError(null);
    setSuggestions(null);
    try {
      const results = await searchCities(name);
      if (searchId.current === id) setSuggestions(results);
    } catch (reason) {
      if (searchId.current === id) setError(message(reason));
    } finally {
      if (searchId.current === id) setBusy(false);
    }
  }

  function choose(city: CitySuggestion) {
    searchId.current += 1;
    setQuery(city.name);
    setSuggestions(null);
    setError(null);
    onSelect(city);
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.iconBubble}><MapPin size={20} color={BLUE} /></View>
        <View style={styles.headingCopy}>
          <Text style={styles.sectionTitle}>{label}</Text>
          <Text style={styles.helper}>{hint}</Text>
        </View>
      </View>

      {selected ? (
        <View style={styles.selectedRow}>
          <View style={styles.selectedCopy}>
            <Text style={styles.selectedName}>{selected.name}</Text>
            <Text style={styles.helper}>{selected.country} · {selected.countryCode}</Text>
          </View>
          <Check size={20} color={BLUE} />
          <Pressable accessibilityRole="button" onPress={() => {
            onChange();
            setQuery('');
            setSuggestions(null);
          }} style={styles.textButton}>
            <Text style={styles.textButtonLabel}>Change</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.searchRow}>
            <TextInput
              accessibilityLabel={`${label} city name`}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={100}
              onChangeText={(value) => {
                searchId.current += 1;
                setQuery(value);
                setSuggestions(null);
                setError(null);
                setBusy(false);
              }}
              onSubmitEditing={() => searchCity()}
              placeholder="Type a city name"
              placeholderTextColor="#8892A2"
              returnKeyType="search"
              style={styles.searchInput}
              value={query}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={`Search ${label.toLowerCase()} cities`}
              disabled={busy} onPress={() => searchCity()} style={[styles.searchButton, busy && styles.disabled]}>
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Search size={19} color="#fff" />}
              <Text style={styles.searchButtonText}>Search</Text>
            </Pressable>
          </View>
          {error && <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}
          {suggestions && (
            <View style={styles.suggestions}>
              <Text style={styles.suggestionsTitle}>RECOMMENDED MATCHES</Text>
              {suggestions.length === 0 ? <Text style={styles.emptyText}>No cities found. Try another spelling.</Text> :
                suggestions.map((city, index) => (
                  <Pressable key={`${city.name}-${city.countryCode}-${city.latitude}-${index}`}
                    accessibilityRole="button" accessibilityLabel={`Select ${city.name}, ${city.country}`}
                    onPress={() => choose(city)} style={styles.suggestionRow}>
                    <View style={styles.suggestionIcon}><MapPin size={17} color={BLUE} /></View>
                    <View style={styles.suggestionCopy}>
                      <Text style={styles.suggestionName}>{city.name}</Text>
                      <Text style={styles.helper}>{city.country}</Text>
                    </View>
                    <ArrowRight size={17} color="#7E8999" />
                  </Pressable>
                ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

function NumberField({
  label, value, onChange, suffix, placeholder,
}: { label: string; value: string; onChange(value: string): void; suffix?: string; placeholder: string }) {
  const [focused, setFocused] = useState(false);

  function handleChange(input: string) {
    if (!suffix) {
      onChange(input.replace(/\D/g, '').slice(0, 3));
      return;
    }

    const cleaned = input.replace(/[^\d.]/g, '');
    const [whole, ...fraction] = cleaned.split('.');
    onChange(fraction.length > 0
      ? `${whole || '0'}.${fraction.join('').slice(0, 2)}`
      : whole);
  }

  return <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={[styles.fieldInputWrap, focused && styles.fieldInputFocused]}>
      <TextInput accessibilityLabel={label} keyboardType={suffix ? 'decimal-pad' : 'number-pad'}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChangeText={handleChange}
        placeholder={placeholder} placeholderTextColor="#8892A2" style={styles.fieldInput} value={value} />
      {suffix && <Text style={styles.fieldSuffix}>{suffix}</Text>}
    </View>
  </View>;
}

function DateTimeFields({
  label, date, time, minimumDate, onDate, onTime,
}: { label: string; date: string; time: string; minimumDate?: string; onDate(value: string): void; onTime(value: string): void }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [timeFocused, setTimeFocused] = useState(false);

  function handleTime(input: string) {
    const cleaned = input.replace(/[^\d:]/g, '');
    if (cleaned.includes(':')) {
      const [hours, ...minutes] = cleaned.split(':');
      onTime(`${hours.slice(0, 2)}:${minutes.join('').slice(0, 2)}`);
      return;
    }

    const digits = cleaned.slice(0, 4);
    onTime(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
  }

  return <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={styles.dateRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()} date`}
        onPress={() => setCalendarOpen(true)} style={[styles.fieldInputWrap, styles.dateInputWrap]}>
        <CalendarDays size={17} color="#7E8999" />
        <Text style={[styles.dateValue, !date && styles.datePlaceholder]}>{date || 'Choose date'}</Text>
      </Pressable>
      <View style={[styles.fieldInputWrap, styles.timeInputWrap, timeFocused && styles.fieldInputFocused]}>
        <TextInput accessibilityLabel={`${label} time`} keyboardType="number-pad"
          onFocus={() => setTimeFocused(true)} onBlur={() => setTimeFocused(false)}
          onChangeText={handleTime} placeholder="HH:MM" placeholderTextColor="#8892A2"
          style={styles.fieldInput} value={time} maxLength={5} />
      </View>
    </View>
    <CalendarPicker label={label} value={date} visible={calendarOpen} minimumDate={minimumDate}
      onSelect={onDate} onClose={() => setCalendarOpen(false)} />
  </View>;
}

function validDateTime(date: string, time: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  const parsed = new Date(`${date}T${time}:00`);
  return !Number.isNaN(parsed.getTime()) &&
    `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}` === date;
}

function ticketArrivalDate(ticket: FlightItinerary | undefined): string | null {
  const outbound = ticket?.outbound ?? [];
  const arrival = outbound[outbound.length - 1]?.arrivalTime;
  const date = arrival?.slice(0, 10);
  return date && validDateTime(date, '12:00') ? date : null;
}

function trainArrivalDate(ticket: TrainItinerary | undefined): string | null {
  const date = ticket?.outbound.arrivalTime.slice(0, 10);
  return date && validDateTime(date, '12:00') ? date : null;
}

function busArrivalDate(ticket: BusItinerary | undefined): string | null {
  const date = ticket?.outbound.arrivalTime.slice(0, 10);
  return date && validDateTime(date, '12:00') ? date : null;
}

function timeLabel(value: string): string {
  return value ? value.replace('T', ' · ') : 'Time unavailable';
}

function SegmentList({ title, segments }: { title: string; segments: FlightSegment[] }) {
  return <View style={styles.segmentGroup}>
    <Text style={styles.segmentGroupTitle}>{title}</Text>
    {segments.map((segment, index) => <View key={`${segment.flightNumber}-${index}`} style={styles.segment}>
      <View style={styles.segmentRail}><View style={styles.railDot} /><View style={styles.railLine} /><View style={styles.railDot} /></View>
      <View style={styles.segmentBody}>
        <Text style={styles.segmentRoute}>{segment.departureAirport} → {segment.arrivalAirport}</Text>
        <Text style={styles.segmentTime}>{timeLabel(segment.departureTime)} → {timeLabel(segment.arrivalTime)}</Text>
        <Text style={styles.segmentAirline}>{segment.airline || 'Airline unavailable'}{segment.flightNumber ? ` · ${segment.flightNumber}` : ''}</Text>
      </View>
    </View>)}
  </View>;
}

function TicketCard({ ticket, index, selected, onSelect }: {
  ticket: FlightItinerary; index: number; selected: boolean; onSelect(): void;
}) {
  const [linkError, setLinkError] = useState<string | null>(null);

  async function openFlight(url: string) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'www.google.com' ||
          !parsed.pathname.startsWith('/travel/flights')) {
        throw new Error('This flight link is unavailable.');
      }
      await Linking.openURL(url);
      setLinkError(null);
    } catch {
      setLinkError('Could not open Google Flights. Please try again.');
    }
  }

  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: ticket.currency || 'EUR', maximumFractionDigits: 0 })
    .format(ticket.totalPrice);
  const outbound = ticket.outbound ?? [];
  const returning = ticket.returning ?? [];
  const urls = ticket.viewUrls ?? [];

  return <View style={[styles.ticketCard, selected && styles.ticketSelected]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${selected ? 'Hide' : 'Show'} details for ticket ${index + 1}, ${price}`}
      accessibilityState={{ expanded: selected }}
      onPress={onSelect} style={styles.ticketHeader}>
      <View style={styles.ticketNumber}><Ticket size={18} color={BLUE} /></View>
      <View style={styles.ticketMain}>
        <Text style={styles.ticketEyebrow}>OPTION {index + 1} · {ticket.ticketOption === 'ROUND_TRIP' ? 'ROUND TRIP' : 'TWO ONE-WAY'}</Text>
        <Text style={styles.ticketRoute}>{outbound[0]?.departureAirport || 'Origin'} → {outbound[outbound.length - 1]?.arrivalAirport || 'Destination'}</Text>
      </View>
      <View style={styles.ticketPriceWrap}>
        <Text style={styles.ticketPrice}>{price}</Text>
        <Text style={styles.ticketPriceHint}>total</Text>
      </View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`${selected ? 'Hide' : 'Show'} details for ticket ${index + 1}`}
      accessibilityState={{ expanded: selected }} onPress={onSelect} style={styles.ticketSummary}>
      <Text style={styles.ticketSummaryText}>{outbound.length} outbound flight{outbound.length === 1 ? '' : 's'} · {returning.length} return flight{returning.length === 1 ? '' : 's'}</Text>
      <Text style={styles.ticketDetailsToggle}>{selected ? 'Details shown' : 'Tap for details'} {selected ? '⌃' : '⌄'}</Text>
    </Pressable>
    {selected && <View style={styles.ticketDetails}>
      <SegmentList title="OUTBOUND" segments={outbound} />
      <SegmentList title="RETURN" segments={returning} />
      <Text style={styles.linkNote}>Google Flights opens the matching search. Prices and availability may change.</Text>
      {urls.map((url, urlIndex) => <Pressable key={`${url}-${urlIndex}`} accessibilityRole="link"
        onPress={() => openFlight(url)} style={styles.linkButton}>
        <ExternalLink size={16} color="#fff" />
        <Text style={styles.linkButtonText}>{urls.length > 1 ? `View ${urlIndex === 0 ? 'outbound' : 'return'} on Google Flights` : 'View on Google Flights'}</Text>
      </Pressable>)}
      {urls.length === 0 && <Text style={styles.helper}>No Google Flights link is available for this ticket.</Text>}
      {linkError && <Text accessibilityRole="alert" style={styles.errorText}>{linkError}</Text>}
    </View>}
  </View>;
}

export default function TripPlanningScreen({ group, initialPlan, onGroupPlanSaved }: {
  group?: CreatedTripGroup;
  initialPlan?: SavedTripPlan;
  onGroupPlanSaved?: (plan: SavedTripPlan) => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const airportRequestId = useRef(0);
  const flightRequestId = useRef(0);
  const accommodationRequestId = useRef(0);
  const saveRequestId = useRef(0);
  const savePending = useRef(false);
  const placeRequestId = useRef(0);
  const placePending = useRef(false);
  const safetyRequestId = useRef(0);
  const safetyPending = useRef(false);
  const hotlinesRequestId = useRef(0);
  const newsRequestId = useRef(0);
  const newsPending = useRef(false);
  const weatherRequestId = useRef(0);
  const weatherPending = useRef(false);
  const historyRequestId = useRef(0);
  const historyPending = useRef(false);
  const [departureCity, setDepartureCity] = useState<CitySuggestion | null>(null);
  const [destinationCity, setDestinationCity] = useState<CitySuggestion | null>(null);
  const [airports, setAirports] = useState<Airport[]>([]);
  const [airport, setAirport] = useState<Airport | null>(null);
  const [airportsBusy, setAirportsBusy] = useState(false);
  const [airportsError, setAirportsError] = useState<string | null>(null);
  const [budget, setBudget] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [fromTime, setFromTime] = useState('');
  const [untilDate, setUntilDate] = useState('');
  const [untilTime, setUntilTime] = useState('');
  const [nights, setNights] = useState('');
  const [adults, setAdults] = useState('1');
  const [ticketOption, setTicketOption] = useState<TicketOption>('ROUND_TRIP');
  const [transport, setTransport] = useState<'PLANE' | 'BUS' | 'TRAIN'>('PLANE');
  const [tickets, setTickets] = useState<FlightItinerary[] | null>(null);
  const [trainTickets, setTrainTickets] = useState<TrainItinerary[] | null>(null);
  const [busTickets, setBusTickets] = useState<BusItinerary[] | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<number | null>(null);
  const [selectedTrainTicket, setSelectedTrainTicket] = useState<number | null>(null);
  const [selectedBusTicket, setSelectedBusTicket] = useState<number | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [checkInDate, setCheckInDate] = useState('');
  const [checkInSource, setCheckInSource] = useState<'ticket' | 'calendar' | null>(null);
  const [checkInCalendarOpen, setCheckInCalendarOpen] = useState(false);
  const [accommodationBudget, setAccommodationBudget] = useState('');
  const [accommodationPropertyTypes, setAccommodationPropertyTypes] = useState<AccommodationPropertyType[]>([]);
  const [accommodationMinimumGuestRating, setAccommodationMinimumGuestRating] = useState<AccommodationGuestRating | null>(null);
  const [accommodationAmenities, setAccommodationAmenities] = useState<AccommodationAmenity[]>([]);
  const [accommodationSortOrder, setAccommodationSortOrder] = useState<AccommodationSortOrder>('LOWEST_PRICE');
  const [accommodations, setAccommodations] = useState<AccommodationOffer[] | null>(null);
  const [accommodationBusy, setAccommodationBusy] = useState(false);
  const [accommodationError, setAccommodationError] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [planDescription, setPlanDescription] = useState('');
  const [titleFocused, setTitleFocused] = useState(false);
  const [descriptionFocused, setDescriptionFocused] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedPlan, setSavedPlan] = useState<SavedTripPlan | null>(null);
  const [hasSavedBefore, setHasSavedBefore] = useState(false);
  const [exploreTopic, setExploreTopic] = useState<'places' | 'events'>('places');
  const [placeCategory, setPlaceCategory] = useState<PlaceCategory>(PLACE_CATEGORIES[0].id);
  const [placesByCategory, setPlacesByCategory] = useState<Partial<Record<PlaceCategory, PlaceRecommendationPage>>>({});
  const [placesBusy, setPlacesBusy] = useState(false);
  const [loadingPlacePage, setLoadingPlacePage] = useState<number | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [safety, setSafety] = useState<DestinationSafety | null>(null);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [hotlines, setHotlines] = useState<CountryHotlines | null>(null);
  const [hotlinesBusy, setHotlinesBusy] = useState(false);
  const [hotlinesError, setHotlinesError] = useState<string | null>(null);
  const [news, setNews] = useState<NewsArticle[] | null>(null);
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [weather, setWeather] = useState<DestinationWeather | null>(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoricalWeather | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialPlan) return;

    const origin: CitySuggestion = {
      name: initialPlan.departureCity,
      lookupName: initialPlan.departureCity,
      country: initialPlan.departureCountryCode,
      countryCode: initialPlan.departureCountryCode,
      latitude: null,
      longitude: null,
    };
    const destination: CitySuggestion = {
      name: initialPlan.destinationCity,
      lookupName: initialPlan.destinationCity,
      country: initialPlan.countryCode,
      countryCode: initialPlan.countryCode,
      latitude: null,
      longitude: null,
    };

    setDepartureCity(origin);
    setDestinationCity(destination);
    setTransport(initialPlan.transportMode);
    setBudget(String(initialPlan.transportBudget));
    setAccommodationBudget(String(initialPlan.accommodationBudget));
    setAccommodationPropertyTypes(initialPlan.accommodationPropertyTypes ?? []);
    setAccommodationMinimumGuestRating(initialPlan.accommodationMinimumGuestRating ?? null);
    setAccommodationAmenities(initialPlan.accommodationAmenities ?? []);
    setAccommodationSortOrder(initialPlan.accommodationSortOrder ?? 'LOWEST_PRICE');
    setFromDate(initialPlan.departureFrom.slice(0, 10));
    setFromTime(initialPlan.departureFrom.slice(11, 16));
    setUntilDate(initialPlan.departureUntil.slice(0, 10));
    setUntilTime(initialPlan.departureUntil.slice(11, 16));
    setNights(String(initialPlan.stayingNights));
    setAdults(String(initialPlan.adults));
    setTicketOption(initialPlan.ticketOption);
    setPlanTitle(initialPlan.title);
    setPlanDescription(initialPlan.description ?? '');
    setHasSavedBefore(true);
    setSavedPlan(null);
    setAirports([]);
    setAirport(null);

    if (initialPlan.transportMode !== 'PLANE' || !initialPlan.originAirport) return;

    const requestId = ++airportRequestId.current;
    setAirportsBusy(true);
    setAirportsError(null);
    void getCityAirports(origin)
      .then((results) => {
        if (airportRequestId.current !== requestId) return;
        setAirports(results);
        setAirport(results.find((candidate) => candidate.iataCode === initialPlan.originAirport) ?? null);
      })
      .catch((reason) => {
        if (airportRequestId.current === requestId) setAirportsError(message(reason));
      })
      .finally(() => {
        if (airportRequestId.current === requestId) setAirportsBusy(false);
      });

    return () => { airportRequestId.current += 1; };
  }, [initialPlan?.id]);

  function clearHistory() {
    historyRequestId.current += 1;
    historyPending.current = false;
    setHistory(null);
    setHistoryBusy(false);
    setHistoryError(null);
  }

  async function loadHistory() {
    const stay = Number(nights);
    if (!destinationCity || !/^\d{4}-\d{2}-\d{2}$/.test(checkInDate)
        || !/^\d+$/.test(nights) || stay < 1 || stay > 365 || historyPending.current) return;

    const requestId = ++historyRequestId.current;
    historyPending.current = true;
    setHistoryBusy(true);
    setHistoryError(null);

    try {
      const result = await getHistoricalWeather(destinationCity, checkInDate, stay);
      if (historyRequestId.current === requestId) setHistory(result);
    } catch (reason) {
      if (historyRequestId.current === requestId) setHistoryError(message(reason));
    } finally {
      if (historyRequestId.current === requestId) {
        historyPending.current = false;
        setHistoryBusy(false);
      }
    }
  }

  function clearWeather() {
    clearHistory();
    weatherRequestId.current += 1;
    weatherPending.current = false;
    setWeather(null);
    setWeatherBusy(false);
    setWeatherError(null);
  }

  async function loadWeather() {
    if (!destinationCity || weatherPending.current) return;

    const requestId = ++weatherRequestId.current;
    weatherPending.current = true;
    setWeatherBusy(true);
    setWeatherError(null);

    try {
      const result = await getDestinationWeather(destinationCity);
      if (weatherRequestId.current === requestId) setWeather(result);
    } catch (reason) {
      if (weatherRequestId.current === requestId) setWeatherError(message(reason));
    } finally {
      if (weatherRequestId.current === requestId) {
        weatherPending.current = false;
        setWeatherBusy(false);
      }
    }
  }

  function clearNews() {
    newsRequestId.current += 1;
    newsPending.current = false;
    setNews(null);
    setNewsBusy(false);
    setNewsError(null);
  }

  async function loadNews() {
    if (!destinationCity || newsPending.current) return;

    const requestId = ++newsRequestId.current;
    newsPending.current = true;
    setNewsBusy(true);
    setNewsError(null);

    try {
      const result = await getCityNews(destinationCity);
      if (newsRequestId.current === requestId) setNews(result);
    } catch (reason) {
      if (newsRequestId.current === requestId) setNewsError(message(reason));
    } finally {
      if (newsRequestId.current === requestId) {
        newsPending.current = false;
        setNewsBusy(false);
      }
    }
  }

  function clearHotlines() {
    hotlinesRequestId.current += 1;
    setHotlines(null);
    setHotlinesBusy(false);
    setHotlinesError(null);
  }

  async function loadHotlines(city: CitySuggestion) {
    const requestId = ++hotlinesRequestId.current;
    setHotlinesBusy(true);
    setHotlinesError(null);

    try {
      const result = await getCountryHotlines(city.countryCode);
      if (hotlinesRequestId.current === requestId) setHotlines(result);
    } catch (reason) {
      if (hotlinesRequestId.current === requestId) setHotlinesError(message(reason));
    } finally {
      if (hotlinesRequestId.current === requestId) setHotlinesBusy(false);
    }
  }

  function clearSafety() {
    safetyRequestId.current += 1;
    safetyPending.current = false;
    setSafety(null);
    setSafetyBusy(false);
    setSafetyError(null);
  }

  async function checkSafety() {
    if (!destinationCity || safetyPending.current) return;

    const requestId = ++safetyRequestId.current;
    safetyPending.current = true;
    setSafetyBusy(true);
    setSafetyError(null);

    try {
      const result = await getDestinationSafety(destinationCity);
      if (safetyRequestId.current === requestId) setSafety(result);
    } catch (reason) {
      if (safetyRequestId.current === requestId) setSafetyError(message(reason));
    } finally {
      if (safetyRequestId.current === requestId) {
        safetyPending.current = false;
        setSafetyBusy(false);
      }
    }
  }

  function clearPlaces() {
    placeRequestId.current += 1;
    placePending.current = false;
    setPlacesByCategory({});
    setPlacesBusy(false);
    setLoadingPlacePage(null);
    setPlacesError(null);
    setPlaceCategory(PLACE_CATEGORIES[0].id);
  }

  async function loadPlaces(city: CitySuggestion, categoryId: PlaceCategory, page = 0) {
    if (placePending.current) return;

    const requestId = ++placeRequestId.current;
    placePending.current = true;
    setPlacesBusy(true);
    setLoadingPlacePage(page);
    setPlacesError(null);

    try {
      const places = await getPlaceRecommendations(city, categoryId, page);
      if (placeRequestId.current === requestId) {
        setPlacesByCategory((current) => {
          const previous = current[categoryId]?.items ?? [];
          const existingUrls = new Set(previous.map((place) => place.mapsUrl));
          const additional = places.items.filter((place) => {
            if (existingUrls.has(place.mapsUrl)) return false;
            existingUrls.add(place.mapsUrl);
            return true;
          });
          return {
            ...current,
            [categoryId]: {
              items: page === 0 ? places.items : [...previous, ...additional],
              nextPage: places.nextPage,
            },
          };
        });
      }
    } catch (reason) {
      if (placeRequestId.current === requestId) setPlacesError(message(reason));
    } finally {
      if (placeRequestId.current === requestId) {
        placePending.current = false;
        setPlacesBusy(false);
        setLoadingPlacePage(null);
      }
    }
  }

  function selectDestination(city: CitySuggestion) {
    clearPlaces();
    clearSafety();
    clearHotlines();
    clearNews();
    clearWeather();
    setDestinationCity(city);
    clearTickets();
    clearAccommodations();
    void loadPlaces(city, PLACE_CATEGORIES[0].id);
    void loadHotlines(city);
  }

  function changeDestination() {
    clearPlaces();
    clearSafety();
    clearHotlines();
    clearNews();
    clearWeather();
    setDestinationCity(null);
    clearTickets();
    clearAccommodations();
  }

  function selectPlaceCategory(categoryId: PlaceCategory) {
    if (!destinationCity || placesBusy || categoryId === placeCategory) return;
    setPlaceCategory(categoryId);
    setPlacesError(null);
    if (!(categoryId in placesByCategory)) void loadPlaces(destinationCity, categoryId);
  }

  function clearSavedPlan() {
    saveRequestId.current += 1;
    setSavedPlan(null);
    setSaveError(null);
  }

  function clearAccommodations() {
    accommodationRequestId.current += 1;
    setAccommodations(null);
    setAccommodationError(null);
  }

  function clearTickets(presetChanged = true) {
    if (presetChanged) clearSavedPlan();
    flightRequestId.current += 1;
    setTickets(null);
    setTrainTickets(null);
    setBusTickets(null);
    setSelectedTicket(null);
    setSelectedTrainTicket(null);
    setSelectedBusTicket(null);
    setFormError(null);
    if (checkInSource === 'ticket') {
      clearHistory();
      setCheckInDate('');
      setCheckInSource(null);
      clearAccommodations();
    }
  }

  function chooseTicket(index: number) {
    if (selectedTicket === index) {
      setSelectedTicket(null);
      if (checkInSource === 'ticket') setCheckInSource('calendar');
      return;
    }

    setSelectedTicket(index);
    const date = ticketArrivalDate(tickets?.[index]);
    if (date) {
      if (date !== checkInDate) clearHistory();
      setCheckInDate(date);
      setCheckInSource('ticket');
      clearAccommodations();
    } else if (checkInSource === 'ticket') {
      clearHistory();
      setCheckInDate('');
      setCheckInSource(null);
      clearAccommodations();
    }
  }

  function chooseTrainTicket(index: number) {
    if (selectedTrainTicket === index) {
      setSelectedTrainTicket(null);
      if (checkInSource === 'ticket') setCheckInSource('calendar');
      return;
    }

    setSelectedTrainTicket(index);
    const date = trainArrivalDate(trainTickets?.[index]);
    if (date) {
      if (date !== checkInDate) clearHistory();
      setCheckInDate(date);
      setCheckInSource('ticket');
      clearAccommodations();
    }
  }

  function chooseBusTicket(index: number) {
    if (selectedBusTicket === index) {
      setSelectedBusTicket(null);
      if (checkInSource === 'ticket') setCheckInSource('calendar');
      return;
    }

    setSelectedBusTicket(index);
    const date = busArrivalDate(busTickets?.[index]);
    if (date) {
      if (date !== checkInDate) clearHistory();
      setCheckInDate(date);
      setCheckInSource('ticket');
      clearAccommodations();
    }
  }

  async function submitAccommodations() {
    if (accommodationBusy) return;
    setAccommodationError(null);
    if (!destinationCity) {
      setAccommodationError('Choose a destination city first.');
      return;
    }
    if (!validDateTime(checkInDate, '12:00')) {
      setAccommodationError('Choose a check-in date from the calendar or a travel option.');
      return;
    }
    const stay = Number(nights);
    const people = Number(adults);
    if (!/^[1-9]$/.test(adults) || people < 1 || people > 9) {
      setAccommodationError('Choose 1 to 9 adults.');
      return;
    }
    if (!/^\d+$/.test(nights) || stay < 1 || stay > 365) {
      setAccommodationError('Enter a stay of 1 to 365 nights.');
      return;
    }
    const amount = Number(accommodationBudget);
    if (!/^\d+(\.\d{1,2})?$/.test(accommodationBudget) || amount <= 0 || amount > 999_999_999.99) {
      setAccommodationError('Enter an accommodation budget greater than zero, in EUR.');
      return;
    }

    const id = ++accommodationRequestId.current;
    setAccommodations(null);
    setAccommodationBusy(true);
    try {
      const results = await searchAccommodations({
        destinationCity: destinationCity.lookupName || destinationCity.name,
        countryCode: destinationCity.countryCode,
        checkInDate,
        stayingNights: stay,
        budget: amount,
        adults: people,
        propertyTypes: accommodationPropertyTypes,
        minimumGuestRating: accommodationMinimumGuestRating,
        amenities: accommodationAmenities,
        sortOrder: accommodationSortOrder,
      });
      if (accommodationRequestId.current === id) setAccommodations(results);
    } catch (reason) {
      if (accommodationRequestId.current === id) setAccommodationError(message(reason));
    } finally {
      setAccommodationBusy(false);
    }
  }

  async function savePlan() {
    if (savePending.current || savedPlan) return;
    setSaveError(null);

    const title = planTitle.trim();
    const description = planDescription.trim();
    if (!title || title.length > 120 || /[\u0000-\u001F\u007F]/.test(title)) {
      setSaveError('Enter a plan title of up to 120 characters.');
      return;
    }
    if (description.length > 2000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(description)) {
      setSaveError('The description contains invalid characters.');
      return;
    }
    if (!departureCity || !destinationCity || (transport === 'PLANE' && !airport?.iataCode)) {
      setSaveError(transport === 'PLANE'
        ? 'Choose departure and destination cities, plus a departure airport.'
        : 'Choose departure and destination cities.');
      return;
    }
    if (!validDateTime(fromDate, fromTime) || !validDateTime(untilDate, untilTime)) {
      setSaveError('Choose a valid departure period above.');
      return;
    }
    const from = `${fromDate}T${fromTime}:00`;
    const until = `${untilDate}T${untilTime}:00`;
    if (until < from) {
      setSaveError('The last departure time must be after the first.');
      return;
    }
    const stay = Number(nights);
    const people = Number(adults);
    if (!/^[1-9]$/.test(adults) || people < 1 || people > 9) {
      setSaveError('Choose 1 to 9 adults.');
      return;
    }
    if (!/^\d+$/.test(nights) || stay < 1 || stay > 365) {
      setSaveError('Enter a stay of 1 to 365 nights.');
      return;
    }
    const transportAmount = Number(budget);
    const stayAmount = Number(accommodationBudget);
    if (!/^\d+(\.\d{1,2})?$/.test(budget) || transportAmount <= 0 || transportAmount > 999_999_999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(accommodationBudget) || stayAmount <= 0 || stayAmount > 999_999_999.99) {
      setSaveError('Enter valid transport and accommodation budgets in EUR.');
      return;
    }

    const id = ++saveRequestId.current;
    savePending.current = true;
    setSaveBusy(true);
    try {
      const result = await saveTripPlan({
        title,
        description: description || null,
        transportMode: transport,
        originAirport: transport === 'PLANE' ? airport!.iataCode : null,
        departureCity: departureCity.lookupName || departureCity.name,
        departureCountryCode: departureCity.countryCode,
        destinationCity: destinationCity.lookupName || destinationCity.name,
        countryCode: destinationCity.countryCode,
        departureFrom: from,
        departureUntil: until,
        stayingNights: stay,
        ticketOption,
        transportBudget: transportAmount,
        accommodationBudget: stayAmount,
        accommodationPropertyTypes,
        accommodationMinimumGuestRating,
        accommodationAmenities,
        accommodationSortOrder,
        adults: people,
      }, group?.id);
      setHasSavedBefore(true);
      if (group) onGroupPlanSaved?.(result);
      if (saveRequestId.current === id) {
        setSavedPlan(result);
      } else {
        setSaveError('An earlier version was saved. Save again to keep your latest changes.');
      }
    } catch (reason) {
      if (saveRequestId.current === id) setSaveError(message(reason));
    } finally {
      savePending.current = false;
      setSaveBusy(false);
    }
  }

  async function selectDeparture(city: CitySuggestion) {
    clearTickets();
    const id = ++airportRequestId.current;
    setDepartureCity(city);
    setAirport(null);
    setAirports([]);
    setAirportsError(null);
    setAirportsBusy(true);
    try {
      const results = await getCityAirports(city);
      if (airportRequestId.current === id) setAirports(results);
    } catch (reason) {
      if (airportRequestId.current === id) setAirportsError(message(reason));
    } finally {
      if (airportRequestId.current === id) setAirportsBusy(false);
    }
  }

  function changeDeparture() {
    airportRequestId.current += 1;
    setDepartureCity(null);
    setAirport(null);
    setAirports([]);
    setAirportsBusy(false);
    setAirportsError(null);
    clearTickets();
  }

  async function submit() {
    if (searchBusy) return;
    setFormError(null);
    if (!departureCity || !destinationCity || (transport === 'PLANE' && !airport?.iataCode)) {
      setFormError(transport === 'PLANE'
        ? 'Choose a departure airport and destination city first.'
        : 'Choose departure and destination cities first.');
      return;
    }
    const amount = Number(budget);
    const stay = Number(nights);
    const people = Number(adults);
    if (!/^[1-9]$/.test(adults) || people < 1 || people > 9) {
      setFormError('Choose 1 to 9 adults.');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(budget) || amount <= 0 || amount > 999_999_999.99) {
      setFormError('Enter a travel budget greater than zero, in EUR.');
      return;
    }
    if (!/^\d+$/.test(nights) || stay < 1 || stay > 365) {
      setFormError('Enter a stay of 1 to 365 nights.');
      return;
    }
    if (!validDateTime(fromDate, fromTime) || !validDateTime(untilDate, untilTime)) {
      setFormError('Enter both dates as YYYY-MM-DD and times as HH:MM.');
      return;
    }
    const from = `${fromDate}T${fromTime}:00`;
    const until = `${untilDate}T${untilTime}:00`;
    if (until < from) {
      setFormError('The last departure time must be after the first.');
      return;
    }

    clearTickets(false);
    const id = ++flightRequestId.current;
    setSearchBusy(true);
    try {
      if (transport === 'PLANE') {
        const results = await searchFlights({
          originAirport: airport!.iataCode!,
          destinationCity: destinationCity.lookupName || destinationCity.name,
          countryCode: destinationCity.countryCode,
          budget: amount,
          departureFrom: from,
          departureUntil: until,
          stayingNights: stay,
          ticketOption,
          adults: people,
        });
        if (flightRequestId.current === id) setTickets(results);
      } else if (transport === 'TRAIN') {
        const results = await searchTrains({
          originCity: departureCity.lookupName || departureCity.name,
          originCountryCode: departureCity.countryCode,
          destinationCity: destinationCity.lookupName || destinationCity.name,
          countryCode: destinationCity.countryCode,
          budget: amount,
          departureFrom: from,
          departureUntil: until,
          stayingNights: stay,
          ticketOption,
          adults: people,
        });
        if (flightRequestId.current === id) setTrainTickets(results);
      } else {
        const results = await searchBuses({
          originCity: departureCity.lookupName || departureCity.name,
          originCountryCode: departureCity.countryCode,
          destinationCity: destinationCity.lookupName || destinationCity.name,
          countryCode: destinationCity.countryCode,
          budget: amount,
          departureFrom: from,
          departureUntil: until,
          stayingNights: stay,
          ticketOption,
          adults: people,
        });
        if (flightRequestId.current === id) setBusTickets(results);
      }
    } catch (reason) {
      if (flightRequestId.current === id) setFormError(message(reason));
    } finally {
      setSearchBusy(false);
    }
  }

  return <View style={styles.screen}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 24) + 28 }]}>
      <View style={styles.content}>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel={group ? 'Back to group' : 'Back to map'}
            onPress={() => group ? router.replace({ pathname: '/trip-groups', params: { groupId: group.id } })
              : router.push('/map')} style={styles.backButton}>
            <ArrowLeft size={21} color={INK} />
          </Pressable>
          <Text style={styles.brand}>WalkAround</Text>
          <View style={styles.topSpacer} />
        </View>

        <View style={styles.hero}>
          <View style={styles.heroDecorOne} /><View style={styles.heroDecorTwo} />
          <View style={styles.heroBadge}><Sparkles size={15} color="#fff" /><Text style={styles.heroBadgeText}>YOUR NEXT ADVENTURE</Text></View>
          <Text accessibilityRole="header" style={styles.heroTitle}>Where to next?</Text>
          <Text style={styles.heroSubtitle}>A few choices, and your trip starts taking shape.</Text>
          <View style={styles.heroRoute}><View style={styles.routeDot} /><View style={styles.routeLine} />
            {transport === 'PLANE' ? <Plane size={22} color="#fff" />
              : transport === 'BUS' ? <BusFront size={22} color="#fff" />
                : <TrainFront size={22} color="#fff" />}
          </View>
        </View>

        {group ? <View style={styles.groupCard}>
          {group.pictureUrl ? <GroupPicture groupId={group.id} size={42} />
            : <View style={styles.groupIcon}><UsersRound size={22} color={BLUE} /></View>}
          <View style={styles.groupCopy}>
            <Text style={styles.sectionTitle}>{group.name}</Text>
            <Text style={styles.helper}>{initialPlan
              ? `${initialPlan.current ? 'Current group plan' : 'Group plan'}: ${initialPlan.title}. Search again for live offers.`
              : 'Search together and save a preset for this group.'}</Text>
          </View>
        </View> : <View style={styles.groupCard}>
          <View style={styles.groupIcon}><UsersRound size={22} color={BLUE} /></View>
          <View style={styles.groupCopy}>
            <Text style={styles.sectionTitle}>Planning with others?</Text>
            <Text style={styles.helper}>Create a space for your trip group.</Text>
          </View>
          <View style={styles.groupActions}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/trip-group-create')}
              style={styles.groupButton}><Text style={styles.groupButtonText}>Create a group</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push('/trip-groups')}
              style={styles.groupSecondaryButton}><Text style={styles.groupSecondaryText}>Your groups</Text></Pressable>
          </View>
        </View>}

        <View style={styles.card}>
          <View style={styles.stepRow}><Text style={styles.stepNumber}>01</Text><Text style={styles.stepLabel}>START YOUR ROUTE</Text></View>
          <CityPicker label="Leaving from" hint="Choose your departure city"
            selected={departureCity} onSelect={selectDeparture} onChange={changeDeparture} />

          {departureCity && transport === 'PLANE' && <View style={styles.airportSection}>
            <Text style={styles.fieldLabel}>Choose your airport</Text>
            {airportsBusy ? <View style={styles.loadingRow}><ActivityIndicator color={BLUE} /><Text style={styles.helper}>Finding nearby airports…</Text></View> : null}
            {airportsError && <Text accessibilityRole="alert" style={styles.errorText}>{airportsError}</Text>}
            {!airportsBusy && !airportsError && airports.length === 0 && <Text style={styles.emptyText}>No airports are listed for this city. Try another departure city.</Text>}
            {airports.map((candidate) => <Pressable key={candidate.id} accessibilityRole="radio"
              accessibilityState={{ selected: airport?.id === candidate.id, disabled: !candidate.iataCode }}
              disabled={!candidate.iataCode} onPress={() => { setAirport(candidate); clearTickets(); }}
              style={[styles.airportOption, airport?.id === candidate.id && styles.airportSelected, !candidate.iataCode && styles.disabled]}>
              <View style={[styles.airportIcon, airport?.id === candidate.id && styles.airportIconSelected]}><Plane size={18} color={airport?.id === candidate.id ? '#fff' : BLUE} /></View>
              <View style={styles.airportCopy}>
                <Text style={styles.airportName}>{candidate.name}</Text>
                <Text style={styles.helper}>
                  {candidate.iataCode || 'No IATA code · unavailable for flight search'}
                  {' · '}{candidate.countryCode}
                </Text>
                <Text style={styles.helper}>
                  {candidate.matchType === 'NEARBY' ? 'Nearby airport' : 'City airport'}
                  {' · '}{candidate.distanceKm.toFixed(1)} km from city center
                </Text>
              </View>
              <View style={[styles.radio, airport?.id === candidate.id && styles.radioSelected]}>{airport?.id === candidate.id && <Check size={13} color="#fff" />}</View>
            </Pressable>)}
          </View>}

          <View style={styles.routeDivider}><View style={styles.dividerLine} />
            {transport === 'PLANE' ? <Plane size={17} color={PURPLE} />
              : transport === 'BUS' ? <BusFront size={17} color={PURPLE} />
                : <TrainFront size={17} color={PURPLE} />}
            <View style={styles.dividerLine} />
          </View>
          <CityPicker label="Going to" hint="Choose your destination city"
            selected={destinationCity} onSelect={selectDestination} onChange={changeDestination} />
        </View>

        <DestinationWeatherCard key={`weather-${destinationCity?.lookupName}-${destinationCity?.countryCode}`}
          city={destinationCity} weather={weather} busy={weatherBusy} error={weatherError}
          history={history} historyBusy={historyBusy} historyError={historyError}
          checkInDate={checkInDate} stayingNights={nights} onLoad={() => { void loadWeather(); }}
          onLoadHistory={() => { void loadHistory(); }} />

        <CountryHotlinesCard key={destinationCity?.countryCode || 'none'}
          city={destinationCity} data={hotlines} busy={hotlinesBusy}
          error={hotlinesError} onRetry={() => { if (destinationCity) void loadHotlines(destinationCity); }} />

        <SafetyInformationCard key={`safety-${destinationCity?.lookupName}-${destinationCity?.countryCode}`}
          city={destinationCity} safety={safety} busy={safetyBusy}
          error={safetyError} onCheck={checkSafety} />

        <View style={styles.card}>
          <View style={styles.stepRow}><Text style={styles.stepNumber}>02</Text><Text style={styles.stepLabel}>MAKE IT YOURS</Text></View>
          <View style={styles.sectionHeading}><View style={styles.iconBubble}><Wallet size={20} color={BLUE} /></View><View style={styles.headingCopy}><Text style={styles.sectionTitle}>Your travel details</Text><Text style={styles.helper}>Set your budget and dates</Text></View></View>
          <Text style={styles.fieldLabel}>Travel by</Text>
          <View style={styles.optionRow}>
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: transport === 'PLANE' }}
              onPress={() => { setTransport('PLANE'); clearTickets(); }} style={[styles.option, transport === 'PLANE' && styles.optionSelected]}>
              <Plane size={19} color={transport === 'PLANE' ? BLUE : INK} />
              <Text style={[styles.optionTitle, transport === 'PLANE' && styles.optionTitleSelected]}>Plane</Text>
            </Pressable>
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: transport === 'BUS' }}
              onPress={() => { setTransport('BUS'); clearTickets(); }} style={[styles.option, transport === 'BUS' && styles.optionSelected]}>
              <BusFront size={19} color={transport === 'BUS' ? BLUE : INK} />
              <Text style={[styles.optionTitle, transport === 'BUS' && styles.optionTitleSelected]}>Bus</Text>
            </Pressable>
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: transport === 'TRAIN' }}
              onPress={() => { setTransport('TRAIN'); clearTickets(); }} style={[styles.option, transport === 'TRAIN' && styles.optionSelected]}>
              <TrainFront size={19} color={transport === 'TRAIN' ? BLUE : INK} />
              <Text style={[styles.optionTitle, transport === 'TRAIN' && styles.optionTitleSelected]}>Train</Text>
            </Pressable>
          </View>
          <NumberField label="Adults" value={adults} placeholder="1 to 9"
            onChange={(value) => { setAdults(value); clearTickets(); clearAccommodations(); }} />
          <Text style={styles.helper}>Budgets cover the full trip for {adults || 'your'} adult{adults === '1' ? '' : 's'}.</Text>
          <NumberField label={`${transport === 'PLANE' ? 'Flight' : transport === 'BUS' ? 'Bus' : 'Train'} budget`}
            value={budget} suffix="EUR" placeholder="e.g. 300"
            onChange={(value) => { setBudget(value); clearTickets(); }} />
          <Text style={styles.fieldLabel}>Departure period</Text>
          <Text style={styles.helper}>We’ll look for {transport === 'PLANE' ? 'flights' : transport === 'BUS' ? 'buses' : 'trains'} leaving within this window. A shorter window searches faster.</Text>
          <DateTimeFields label="From" date={fromDate} time={fromTime}
            onDate={(value) => { setFromDate(value); clearTickets(); }} onTime={(value) => { setFromTime(value); clearTickets(); }} />
          <DateTimeFields label="Until" date={untilDate} time={untilTime} minimumDate={fromDate}
            onDate={(value) => { setUntilDate(value); clearTickets(); }} onTime={(value) => { setUntilTime(value); clearTickets(); }} />
          <NumberField label="Nights away" value={nights} placeholder="e.g. 3"
            onChange={(value) => { setNights(value); clearHistory(); clearTickets(); clearAccommodations(); }} />
          <Text style={styles.fieldLabel}>Ticket style</Text>
          <View style={styles.optionRow}>
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: ticketOption === 'ROUND_TRIP' }}
              onPress={() => { setTicketOption('ROUND_TRIP'); clearTickets(); }} style={[styles.option, ticketOption === 'ROUND_TRIP' && styles.optionSelected]}>
              <Text style={[styles.optionTitle, ticketOption === 'ROUND_TRIP' && styles.optionTitleSelected]}>Round trip</Text>
              <Text style={styles.optionHelp}>One return booking</Text>
            </Pressable>
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: ticketOption === 'TWO_ONE_WAY' }}
              onPress={() => { setTicketOption('TWO_ONE_WAY'); clearTickets(); }} style={[styles.option, ticketOption === 'TWO_ONE_WAY' && styles.optionSelected]}>
              <Text style={[styles.optionTitle, ticketOption === 'TWO_ONE_WAY' && styles.optionTitleSelected]}>Two one-way</Text>
              <Text style={styles.optionHelp}>Separate tickets</Text>
            </Pressable>
          </View>
          {formError && <Text accessibilityRole="alert" style={styles.errorText}>{formError}</Text>}
          <Pressable accessibilityRole="button" disabled={searchBusy} onPress={submit}
            style={[styles.primaryButton, searchBusy && styles.disabled]}>
            {searchBusy ? <ActivityIndicator color="#fff" /> : <Search size={20} color="#fff" />}
            <Text style={styles.primaryButtonText}>{searchBusy ? `Finding ${transport === 'PLANE' ? 'flights' : transport === 'BUS' ? 'buses' : 'trains'}…` : `Find ${transport === 'PLANE' ? 'flights' : transport === 'BUS' ? 'buses' : 'trains'}`}</Text>
            {!searchBusy && <ArrowRight size={19} color="#fff" />}
          </Pressable>
        </View>

        {(searchBusy || tickets || trainTickets || busTickets) && <View style={styles.results}>
          <Text style={styles.stepLabel}>{transport === 'PLANE' ? 'FLIGHT' : transport === 'BUS' ? 'BUS' : 'TRAIN'} OPTIONS</Text>
          <Text style={styles.resultsTitle}>{transport === 'PLANE' ? 'Flights' : transport === 'BUS' ? 'Buses' : 'Trains'} for your trip</Text>
          <Text style={styles.helper}>{transport === 'PLANE' ? airport?.iataCode : departureCity?.name} to {destinationCity?.name} · {nights} night{nights === '1' ? '' : 's'} · {adults} adult{adults === '1' ? '' : 's'}</Text>
          {searchBusy && <View style={styles.searchingPanel}><ActivityIndicator color={BLUE} /><Text style={styles.searchingText}>Searching available {transport === 'PLANE' ? 'flights' : transport === 'BUS' ? 'buses' : 'trains'}…</Text><Text style={styles.helper}>This can take a little while.</Text></View>}
          {tickets?.length === 0 && <View style={styles.searchingPanel}><Text style={styles.emptyTitle}>No flights found just yet</Text><Text style={styles.helper}>Try a wider departure period or a larger budget.</Text></View>}
          {trainTickets?.length === 0 && <View style={styles.searchingPanel}><Text style={styles.emptyTitle}>No trains found just yet</Text><Text style={styles.helper}>Try a wider departure period or a larger budget.</Text></View>}
          {busTickets?.length === 0 && <View style={styles.searchingPanel}><Text style={styles.emptyTitle}>No buses found just yet</Text><Text style={styles.helper}>Try a wider departure period or a larger budget.</Text></View>}
          {tickets?.map((ticket, index) => <TicketCard key={`${ticket.totalPrice}-${index}`} ticket={ticket} index={index}
            selected={selectedTicket === index} onSelect={() => chooseTicket(index)} />)}
          {trainTickets?.map((ticket, index) => <TrainTicketCard key={`${ticket.totalPrice}-${index}`} itinerary={ticket} index={index}
            selected={selectedTrainTicket === index} onSelect={() => chooseTrainTicket(index)} />)}
          {busTickets?.map((ticket, index) => <BusTicketCard key={`${ticket.totalPrice}-${index}`} itinerary={ticket} index={index}
            selected={selectedBusTicket === index} onSelect={() => chooseBusTicket(index)} />)}
        </View>}

        <View style={styles.card}>
          <View style={styles.stepRow}><Text style={styles.stepNumber}>03</Text><Text style={styles.stepLabel}>FIND YOUR STAY</Text></View>
          <View style={styles.sectionHeading}>
            <View style={styles.iconBubble}><BedDouble size={20} color={BLUE} /></View>
            <View style={styles.headingCopy}>
              <Text style={styles.sectionTitle}>A place to stay</Text>
              <Text style={styles.helper}>{destinationCity ? `In ${destinationCity.name}, ${destinationCity.country}` : 'Choose a destination city above'}</Text>
            </View>
          </View>
          <Text style={styles.helper}>Select a travel option to use its final arrival date, or choose your first night directly.</Text>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Check-in date · first night</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose accommodation check-in date"
              onPress={() => setCheckInCalendarOpen(true)} style={[styles.fieldInputWrap, styles.checkInInput]}>
              <CalendarDays size={18} color={BLUE} />
              <Text style={[styles.dateValue, !checkInDate && styles.datePlaceholder]}>{checkInDate || 'Choose a date'}</Text>
              <Text style={styles.dateAction}>Change</Text>
            </Pressable>
            {checkInSource === 'ticket' && <Text style={styles.sourceHint}>Suggested from the selected journey’s final arrival date. You can change it.</Text>}
            {checkInSource === 'calendar' && checkInDate && <Text style={styles.sourceHint}>Date chosen from the calendar.</Text>}
            <CalendarPicker label="Check-in" description="Select the first night of your stay" value={checkInDate}
              visible={checkInCalendarOpen} onSelect={(date) => {
                if (date !== checkInDate) clearHistory();
                setCheckInDate(date);
                setCheckInSource('calendar');
                clearAccommodations();
              }} onClose={() => setCheckInCalendarOpen(false)} />
          </View>
          <NumberField label="Accommodation budget" value={accommodationBudget} suffix="EUR" placeholder="e.g. 450"
            onChange={(value) => { setAccommodationBudget(value); clearAccommodations(); clearSavedPlan(); }} />
          <AccommodationPropertyTypePicker value={accommodationPropertyTypes} onChange={(value) => {
            setAccommodationPropertyTypes(value);
            clearAccommodations();
            clearSavedPlan();
          }} />
          <AccommodationGuestRatingPicker value={accommodationMinimumGuestRating} onChange={(value) => {
            if (value === accommodationMinimumGuestRating) return;
            setAccommodationMinimumGuestRating(value);
            clearAccommodations();
            clearSavedPlan();
          }} />
          <AccommodationAmenityPicker value={accommodationAmenities} onChange={(value) => {
            setAccommodationAmenities(value);
            clearAccommodations();
            clearSavedPlan();
          }} />
          <AccommodationSortOrderPicker value={accommodationSortOrder} onChange={(value) => {
            if (value === accommodationSortOrder) return;
            setAccommodationSortOrder(value);
            clearAccommodations();
            clearSavedPlan();
          }} />
          <Text style={styles.helper}>Total budget for {nights || 'your'} night{nights === '1' ? '' : 's'}, including taxes and fees, for {adults || 'your'} adult{adults === '1' ? '' : 's'}.</Text>
          {accommodationError && <Text accessibilityRole="alert" style={styles.errorText}>{accommodationError}</Text>}
          <Pressable accessibilityRole="button" disabled={accommodationBusy} onPress={submitAccommodations}
            style={[styles.primaryButton, accommodationBusy && styles.disabled]}>
            {accommodationBusy ? <ActivityIndicator color="#fff" /> : <Search size={20} color="#fff" />}
            <Text style={styles.primaryButtonText}>{accommodationBusy ? 'Finding stays…' : 'Find stays'}</Text>
            {!accommodationBusy && <ArrowRight size={19} color="#fff" />}
          </Pressable>
        </View>

        {(accommodationBusy || accommodations) && <View style={styles.results}>
          <Text style={styles.stepLabel}>STAY OPTIONS</Text>
          <Text style={styles.resultsTitle}>Stays in {destinationCity?.name}</Text>
          <Text style={styles.helper}>{checkInDate} · {nights} night{nights === '1' ? '' : 's'} · {adults} adult{adults === '1' ? '' : 's'}</Text>
          {accommodationBusy && <View style={styles.searchingPanel}>
            <ActivityIndicator color={BLUE} />
            <Text style={styles.searchingText}>Finding places to stay…</Text>
            <Text style={styles.helper}>Checking full-stay prices and available details.</Text>
          </View>}
          {accommodations?.length === 0 && <View style={styles.searchingPanel}>
            <Text style={styles.emptyTitle}>No stays match these filters</Text>
            <Text style={styles.helper}>Try another date, property type, guest rating, amenity, or budget.</Text>
          </View>}
          {accommodations?.map((offer, index) => <AccommodationOfferCard
            key={`${offer.name}-${offer.checkInDate}-${index}`} offer={offer} index={index} adults={Number(adults)} />)}
        </View>}

        <View style={styles.card}>
          <View style={styles.stepRow}><Text style={styles.stepNumber}>04</Text><Text style={styles.stepLabel}>KEEP YOUR PLAN</Text></View>
          <View style={styles.sectionHeading}>
            <View style={styles.iconBubble}><BookmarkPlus size={20} color={BLUE} /></View>
            <View style={styles.headingCopy}>
              <Text style={styles.sectionTitle}>{group ? 'Save a group plan' : 'Save this trip'}</Text>
              <Text style={styles.helper}>Keep your search choices for another day</Text>
            </View>
          </View>
          <Text style={styles.helper}>Your transport choice, cities{transport === 'PLANE' ? ', departure airport' : ''}, dates, nights, adult count, ticket style, and budgets will be saved{group ? ' for group members' : ''}. Tickets and stay offers can change, so search again when you return.</Text>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Plan title</Text>
            <TextInput accessibilityLabel="Plan title" autoCapitalize="sentences" maxLength={120}
              onFocus={() => setTitleFocused(true)} onBlur={() => setTitleFocused(false)}
              onChangeText={(value) => { setPlanTitle(value); clearSavedPlan(); }}
              placeholder="e.g. Weekend in Paris" placeholderTextColor="#8892A2"
              style={[styles.saveInput, titleFocused && styles.saveInputFocused]} value={planTitle} />
          </View>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Description <Text style={styles.optionalLabel}>(optional)</Text></Text>
            <TextInput accessibilityLabel="Plan description" maxLength={2000} multiline
              onFocus={() => setDescriptionFocused(true)} onBlur={() => setDescriptionFocused(false)}
              onChangeText={(value) => { setPlanDescription(value); clearSavedPlan(); }}
              placeholder={group ? 'Add a note for your group' : 'Add a note for your future self'}
              placeholderTextColor="#8892A2" style={[styles.saveInput, styles.saveDescription, descriptionFocused && styles.saveInputFocused]}
              textAlignVertical="top" value={planDescription} />
          </View>
          {saveError && <Text accessibilityRole="alert" style={styles.errorText}>{saveError}</Text>}
          {savedPlan && <View style={styles.savedNotice}>
            <BookmarkCheck size={20} color={BLUE} />
            <Text accessibilityLiveRegion="polite" style={styles.savedText}>“{savedPlan.title}” was saved.</Text>
          </View>}
          {hasSavedBefore && !savedPlan && <Text style={styles.helper}>Saving these changes will create another plan.</Text>}
          <Pressable accessibilityRole="button" disabled={saveBusy || Boolean(savedPlan)} onPress={savePlan}
            style={[styles.primaryButton, (saveBusy || Boolean(savedPlan)) && styles.disabled]}>
            {saveBusy ? <ActivityIndicator color="#fff" /> : savedPlan ? <BookmarkCheck size={20} color="#fff" /> : <BookmarkPlus size={20} color="#fff" />}
            <Text style={styles.primaryButtonText}>{saveBusy ? 'Saving trip…' : savedPlan ? 'Trip saved' : hasSavedBefore ? 'Save as new plan' : 'Save trip plan'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.stepRow}><Text style={styles.stepNumber}>05</Text><Text style={styles.stepLabel}>EXPLORE YOUR DESTINATION</Text></View>
          <View style={styles.sectionHeading}>
            <View style={styles.iconBubble}><Compass size={20} color={BLUE} /></View>
            <View style={styles.headingCopy}>
              <Text style={styles.sectionTitle}>
                {exploreTopic === 'places' ? 'Places to explore' : 'Events to participate'}
              </Text>
              <Text style={styles.helper}>{destinationCity
                ? `Ideas around ${destinationCity.name}, ${destinationCity.country}`
                : 'Choose a destination city to see recommendations'}</Text>
            </View>
          </View>
          {destinationCity && <>
            <View accessibilityRole="tablist" style={styles.placeCategories}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: exploreTopic === 'places' }}
                onPress={() => setExploreTopic('places')}
                style={[styles.placeCategory, exploreTopic === 'places' && styles.placeCategorySelected]}
              >
                <Text style={[styles.placeCategoryText, exploreTopic === 'places' && styles.placeCategoryTextSelected]}>
                  Places to explore
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: exploreTopic === 'events' }}
                onPress={() => setExploreTopic('events')}
                style={[styles.placeCategory, exploreTopic === 'events' && styles.placeCategorySelected]}
              >
                <Text style={[styles.placeCategoryText, exploreTopic === 'events' && styles.placeCategoryTextSelected]}>
                  Events to participate
                </Text>
              </Pressable>
            </View>
            {exploreTopic === 'places' && <>
              <View style={styles.placeCategories}>
                {PLACE_CATEGORIES.map((category) => <Pressable key={category.id} accessibilityRole="tab"
                  accessibilityState={{ selected: placeCategory === category.id, disabled: placesBusy }}
                  disabled={placesBusy} onPress={() => selectPlaceCategory(category.id)}
                  style={[styles.placeCategory, placeCategory === category.id && styles.placeCategorySelected]}>
                  <Text style={[styles.placeCategoryText, placeCategory === category.id && styles.placeCategoryTextSelected]}>{category.label}</Text>
                </Pressable>)}
              </View>
              {!placesBusy && !placesError && !placesByCategory[placeCategory] &&
                <Pressable accessibilityRole="button" onPress={() => { void loadPlaces(destinationCity, placeCategory); }}
                  style={styles.placeLoadMore}>
                  <Search size={17} color={BLUE} />
                  <Text style={styles.placeLoadMoreText}>Find {PLACE_CATEGORIES.find((item) => item.id === placeCategory)?.label.toLowerCase()}</Text>
                </Pressable>}
              {placesBusy && loadingPlacePage === 0 && <View accessibilityLiveRegion="polite" style={styles.placeStatus}>
                <ActivityIndicator color={BLUE} />
                <Text style={styles.helper}>Finding places around {destinationCity.name}…</Text>
              </View>}
              {placesError && <View style={styles.placeStatus}>
                <Text accessibilityRole="alert" style={styles.errorText}>{placesError}</Text>
                <Pressable accessibilityRole="button" onPress={() => loadPlaces(
                  destinationCity, placeCategory, placesByCategory[placeCategory]?.nextPage ?? 0)}
                  style={styles.placeRetry}><Text style={styles.placeRetryText}>Try again</Text></Pressable>
              </View>}
              {!placesBusy && !placesError && placesByCategory[placeCategory]?.items.length === 0 &&
                <Text style={styles.emptyText}>No places found for this category. Try another destination.</Text>}
              {placesByCategory[placeCategory]?.items.map((place, index) => <PlaceRecommendationCard
                key={`${place.name}-${place.mapsUrl}-${index}`} place={place} />)}
              {placesByCategory[placeCategory]?.nextPage != null && !placesError &&
                <Pressable accessibilityRole="button" disabled={placesBusy}
                  onPress={() => {
                    const nextPage = placesByCategory[placeCategory]?.nextPage;
                    if (nextPage != null) loadPlaces(destinationCity, placeCategory, nextPage);
                  }}
                  style={[styles.placeLoadMore, placesBusy && styles.disabled]}>
                  {placesBusy ? <ActivityIndicator color={BLUE} size="small" /> : <ArrowRight size={17} color={BLUE} />}
                  <Text style={styles.placeLoadMoreText}>{placesBusy ? 'Loading more places…' : 'Load more places'}</Text>
                </Pressable>}
              <Text style={styles.helper}>Recommendations can include nearby places. Check opening times and details before visiting.</Text>
            </>}
            <DestinationEventsSection
              active={exploreTopic === 'events'}
              destinationCity={destinationCity}
              fromDate={fromDate}
              untilDate={untilDate}
              checkInDate={checkInDate}
              nights={nights}
            />
          </>}
        </View>

        <DestinationNewsCard key={`news-${destinationCity?.lookupName}-${destinationCity?.countryCode}`}
          city={destinationCity} articles={news} busy={newsBusy}
          error={newsError} onLoad={() => { void loadNews(); }} />
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F7FB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 16 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 18 },
  topBar: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 42, height: 42, backgroundColor: '#fff', borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { color: BLUE, fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  topSpacer: { width: 42 },
  hero: { backgroundColor: BLUE, borderRadius: 28, padding: 24, minHeight: 216, overflow: 'hidden' },
  heroDecorOne: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: '#3D8BFA', right: -55, top: -70, opacity: 0.58 },
  heroDecorTwo: { position: 'absolute', width: 115, height: 115, borderRadius: 60, borderWidth: 22, borderColor: '#8CC0FF', right: 55, bottom: -75, opacity: 0.26 },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FFFFFF25', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 18 },
  heroBadgeText: { color: '#fff', fontWeight: '800', fontSize: 10, letterSpacing: 1.2 },
  heroTitle: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -1.2, marginTop: 22 },
  heroSubtitle: { color: '#E8F2FF', fontSize: 15, lineHeight: 21, marginTop: 6, maxWidth: 270 },
  heroRoute: { position: 'absolute', right: 25, bottom: 30, width: 105, flexDirection: 'row', alignItems: 'center' },
  groupCard: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#E9EEF4', padding: 16,
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  groupIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
  groupCopy: { flex: 1, minWidth: 160 },
  groupActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  groupButton: { minHeight: 42, borderRadius: 13, backgroundColor: BLUE, paddingHorizontal: 15,
    alignItems: 'center', justifyContent: 'center' },
  groupButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  groupSecondaryButton: { minHeight: 42, borderRadius: 13, borderWidth: 1, borderColor: '#B5D1FA',
    paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  groupSecondaryText: { color: BLUE, fontWeight: '800', fontSize: 13 },
  routeDot: { width: 12, height: 12, borderWidth: 3, borderColor: '#fff', borderRadius: 6 },
  routeLine: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#fff', marginHorizontal: 8 },
  card: { backgroundColor: '#fff', borderRadius: 26, padding: 20, gap: 17, borderWidth: 1, borderColor: '#E9EEF4' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stepNumber: { color: BLUE, fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  stepLabel: { color: '#7A8595', fontWeight: '800', fontSize: 11, letterSpacing: 1.2 },
  section: { gap: 13 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: { width: 43, height: 43, borderRadius: 15, backgroundColor: '#EAF3FF', justifyContent: 'center', alignItems: 'center' },
  headingCopy: { flex: 1 },
  sectionTitle: { color: INK, fontSize: 18, fontWeight: '800' },
  helper: { color: '#7A8595', fontSize: 13, lineHeight: 19 },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#DBE3ED', paddingHorizontal: 14, color: INK, fontSize: 15, backgroundColor: '#FBFCFE' },
  searchButton: { minWidth: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 14, backgroundColor: BLUE, paddingHorizontal: 11 },
  searchButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  disabled: { opacity: 0.48 },
  errorText: { color: '#C51B2D', fontSize: 13, lineHeight: 19 },
  suggestions: { backgroundColor: '#F8FAFD', borderWidth: 1, borderColor: '#E4EAF2', borderRadius: 16, paddingHorizontal: 13, paddingTop: 13 },
  suggestionsTitle: { color: '#7A8595', fontWeight: '800', fontSize: 10, letterSpacing: 1, marginBottom: 5 },
  suggestionRow: { minHeight: 62, borderTopWidth: 1, borderColor: '#E9EDF3', flexDirection: 'row', alignItems: 'center', gap: 10 },
  suggestionIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
  suggestionCopy: { flex: 1 },
  suggestionName: { color: INK, fontWeight: '700', fontSize: 15 },
  emptyText: { color: '#697587', fontSize: 14, lineHeight: 21, paddingVertical: 12 },
  selectedRow: { borderRadius: 16, borderWidth: 1, borderColor: '#A9CAFC', backgroundColor: '#F1F7FF', padding: 13, flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectedCopy: { flex: 1 },
  selectedName: { color: INK, fontWeight: '800', fontSize: 16 },
  textButton: { padding: 7 },
  textButtonLabel: { color: BLUE, fontWeight: '800', fontSize: 13 },
  airportSection: { gap: 9 },
  fieldLabel: { color: INK, fontWeight: '700', fontSize: 14 },
  loadingRow: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12 },
  airportOption: { minHeight: 70, borderWidth: 1, borderColor: '#E1E7EF', borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11 },
  airportSelected: { borderColor: BLUE, backgroundColor: '#F4F8FF' },
  airportIcon: { width: 39, height: 39, borderRadius: 14, backgroundColor: '#ECF4FF', alignItems: 'center', justifyContent: 'center' },
  airportIconSelected: { backgroundColor: BLUE },
  airportCopy: { flex: 1 },
  airportName: { color: INK, fontWeight: '700', fontSize: 14 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#A8B2C1', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { backgroundColor: BLUE, borderColor: BLUE },
  routeDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 1 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E8ECF2' },
  field: { gap: 8 },
  fieldInputWrap: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: '#DBE3ED', borderRadius: 14, backgroundColor: '#FBFCFE' },
  fieldInputFocused: { borderColor: BLUE, backgroundColor: '#fff' },
  fieldInput: { flex: 1, minWidth: 0, color: INK, fontSize: 15, paddingVertical: 0, outlineWidth: 0 },
  saveInput: { minHeight: 50, borderWidth: 1, borderColor: '#DBE3ED', borderRadius: 14, backgroundColor: '#FBFCFE', color: INK, fontSize: 15, paddingHorizontal: 14, outlineWidth: 0 },
  saveInputFocused: { borderColor: BLUE, backgroundColor: '#fff' },
  saveDescription: { minHeight: 92, paddingTop: 13, paddingBottom: 13 },
  optionalLabel: { color: '#7A8595', fontWeight: '400' },
  savedNotice: { borderRadius: 14, backgroundColor: '#EAF3FF', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
  savedText: { color: '#184B94', fontSize: 14, fontWeight: '700', flex: 1 },
  fieldSuffix: { color: '#697587', fontWeight: '800', fontSize: 13 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateInputWrap: { flex: 1.55, minWidth: 0 },
  checkInInput: { justifyContent: 'flex-start' },
  dateValue: { color: INK, fontSize: 14, fontWeight: '600' },
  datePlaceholder: { color: '#8892A2', fontWeight: '400' },
  dateAction: { marginLeft: 'auto', color: BLUE, fontSize: 12, fontWeight: '800' },
  sourceHint: { color: '#66758A', fontSize: 12, lineHeight: 18 },
  timeInputWrap: { flex: 0.85, minWidth: 0 },
  optionRow: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, borderWidth: 1, borderColor: '#DBE3ED', borderRadius: 15, padding: 13, gap: 4 },
  optionSelected: { borderColor: BLUE, backgroundColor: '#F1F7FF' },
  optionTitle: { color: INK, fontWeight: '800', fontSize: 14 },
  optionTitleSelected: { color: BLUE },
  optionHelp: { color: '#7A8595', fontSize: 12 },
  primaryButton: { height: 54, marginTop: 3, borderRadius: 16, backgroundColor: BLUE, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  results: { gap: 12, paddingTop: 10 },
  resultsTitle: { color: INK, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  searchingPanel: { backgroundColor: '#fff', borderRadius: 22, padding: 26, alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#E9EEF4' },
  searchingText: { color: INK, fontSize: 15, fontWeight: '700' },
  emptyTitle: { color: INK, fontSize: 18, fontWeight: '800' },
  ticketCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E3EAF2', borderRadius: 20, overflow: 'hidden' },
  ticketSelected: { borderColor: BLUE, borderWidth: 1.5 },
  ticketHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 15 },
  ticketNumber: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
  ticketMain: { flex: 1 },
  ticketEyebrow: { color: '#7A8595', fontWeight: '800', fontSize: 10, letterSpacing: 0.6 },
  ticketRoute: { color: INK, fontWeight: '800', fontSize: 17, marginTop: 3 },
  ticketPriceWrap: { alignItems: 'flex-end' },
  ticketPrice: { color: BLUE, fontWeight: '800', fontSize: 21 },
  ticketPriceHint: { color: '#7A8595', fontSize: 11 },
  ticketSummary: { borderTopWidth: 1, borderColor: '#EDF1F5', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, paddingVertical: 11, gap: 4 },
  ticketSummaryText: { color: '#697587', fontSize: 12 },
  ticketDetailsToggle: { color: BLUE, fontSize: 12, fontWeight: '700' },
  ticketDetails: { borderTopWidth: 1, borderColor: '#EDF1F5', padding: 15, gap: 15 },
  segmentGroup: { gap: 9 },
  segmentGroupTitle: { color: PURPLE, fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  segment: { flexDirection: 'row', gap: 11 },
  segmentRail: { width: 12, alignItems: 'center', paddingTop: 4 },
  railDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PURPLE },
  railLine: { height: 31, width: 2, backgroundColor: '#D3C4D8' },
  segmentBody: { flex: 1, paddingBottom: 8 },
  segmentRoute: { color: INK, fontSize: 15, fontWeight: '800' },
  segmentTime: { color: '#566276', fontSize: 12, marginTop: 3 },
  segmentAirline: { color: '#7A8595', fontSize: 12, marginTop: 3 },
  linkNote: { color: '#697587', fontSize: 12, lineHeight: 18 },
  linkButton: { minHeight: 44, borderRadius: 13, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  linkButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  placeCategories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  placeCategory: { borderRadius: 18, borderWidth: 1, borderColor: '#DCE5F0', paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#F8FAFD' },
  placeCategorySelected: { borderColor: BLUE, backgroundColor: '#EAF3FF' },
  placeCategoryText: { color: '#566276', fontSize: 13, fontWeight: '700' },
  placeCategoryTextSelected: { color: BLUE },
  placeStatus: { gap: 11, paddingVertical: 10, alignItems: 'flex-start' },
  placeRetry: { minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: '#B5D1FA', justifyContent: 'center', paddingHorizontal: 14 },
  placeRetryText: { color: BLUE, fontSize: 13, fontWeight: '800' },
  placeLoadMore: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: '#B5D1FA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  placeLoadMoreText: { color: BLUE, fontSize: 14, fontWeight: '800' },
});
