import type { FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { UpcomingEvent } from '../events/api/events';

export type PoiFilter = 'all' | 'events' | 'attractions' | 'hotels' | 'restaurants' | 'cafes' | 'markets' | 'bars' | 'pharmacies' | 'atms'
  | 'hospitals' | 'education' | 'museums' | 'worship' | 'banks' | 'fastFood' | 'bakeries' | 'gasStations' | 'clinics'
  | 'postOffices' | 'touristInfo';
/** One filter, or several shown together. `'all'` and an empty list both mean no filter. */
export type PoiFilterSelection = PoiFilter | readonly PoiFilter[];
export type EventTypeFilter = 'all' | 'CULTURAL' | 'SPORTS' | 'OTHER';
export const POI_LAYER_IDS = ['poi-dot', 'poi-label', 'poi-cluster', 'poi-cluster-count'];
export const ATTRACTIONS_FILTER: FilterSpecification = ['in', ['get', 'category'], ['literal', ['tourism', 'culture']]];
const HOSTED_ATTRACTIONS = ['attraction', 'museum', 'theatre', 'arts_centre', 'art_gallery', 'gallery', 'cinema', 'library', 'viewpoint', 'artwork', 'castle', 'monument', 'memorial', 'archaeological_site', 'ruins', 'zoo'];
const HOSTED_ATTRACTIONS_FILTER: FilterSpecification = ['any',
  ['in', ['get', 'class'], ['literal', HOSTED_ATTRACTIONS]],
  ['in', ['get', 'subclass'], ['literal', HOSTED_ATTRACTIONS]],
];
// OSM values of the self-hosted `subtype` field (tourism=* / amenity=*); hosted OpenFreeMap tiles use the same values as `subclass`.
const HOTEL_TYPES = ['hotel', 'motel', 'hostel', 'guest_house'];
const RESTAURANT_TYPES = ['restaurant'];
const CAFE_TYPES = ['cafe'];
const MARKET_TYPES = ['supermarket', 'convenience', 'marketplace'];
const BAR_TYPES = ['bar', 'pub'];
const PHARMACY_TYPES = ['pharmacy'];
const ATM_TYPES = ['atm'];
const HOSPITAL_TYPES = ['hospital'];
const EDUCATION_TYPES = ['school', 'university', 'college', 'kindergarten'];
const MUSEUM_TYPES = ['museum'];
const WORSHIP_TYPES = ['place_of_worship'];
const BANK_TYPES = ['bank'];
const FAST_FOOD_TYPES = ['fast_food'];
const BAKERY_TYPES = ['bakery', 'pastry', 'confectionery'];
const GAS_STATION_TYPES = ['fuel'];
const CLINIC_TYPES = ['clinic', 'doctors', 'dentist'];
const POST_OFFICE_TYPES = ['post_office', 'parcel_locker'];
const TOURIST_INFO_TYPES = ['information', 'viewpoint'];
export const HOTELS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', HOTEL_TYPES]];
export const RESTAURANTS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', RESTAURANT_TYPES]];
export const CAFES_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', CAFE_TYPES]];
export const MARKETS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', MARKET_TYPES]];
export const BARS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', BAR_TYPES]];
export const PHARMACIES_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', PHARMACY_TYPES]];
export const ATMS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', ATM_TYPES]];
export const HOSPITALS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', HOSPITAL_TYPES]];
export const EDUCATION_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', EDUCATION_TYPES]];
export const MUSEUMS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', MUSEUM_TYPES]];
export const WORSHIP_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', WORSHIP_TYPES]];
export const BANKS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', BANK_TYPES]];
export const FAST_FOOD_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', FAST_FOOD_TYPES]];
export const BAKERIES_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', BAKERY_TYPES]];
export const GAS_STATIONS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', GAS_STATION_TYPES]];
export const CLINICS_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', CLINIC_TYPES]];
export const POST_OFFICES_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', POST_OFFICE_TYPES]];
export const TOURIST_INFO_FILTER: FilterSpecification = ['in', ['get', 'subtype'], ['literal', TOURIST_INFO_TYPES]];
const PLACE_FILTERS: Partial<Record<PoiFilter, { pois: FilterSpecification; hosted: FilterSpecification }>> = {
  attractions: { pois: ATTRACTIONS_FILTER, hosted: HOSTED_ATTRACTIONS_FILTER },
  hotels: { pois: HOTELS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', HOTEL_TYPES]] },
  restaurants: { pois: RESTAURANTS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', RESTAURANT_TYPES]] },
  cafes: { pois: CAFES_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', CAFE_TYPES]] },
  markets: { pois: MARKETS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', MARKET_TYPES]] },
  bars: { pois: BARS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', BAR_TYPES]] },
  pharmacies: { pois: PHARMACIES_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', PHARMACY_TYPES]] },
  atms: { pois: ATMS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', ATM_TYPES]] },
  hospitals: { pois: HOSPITALS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', HOSPITAL_TYPES]] },
  education: { pois: EDUCATION_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', EDUCATION_TYPES]] },
  museums: { pois: MUSEUMS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', MUSEUM_TYPES]] },
  worship: { pois: WORSHIP_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', WORSHIP_TYPES]] },
  banks: { pois: BANKS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', BANK_TYPES]] },
  fastFood: { pois: FAST_FOOD_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', FAST_FOOD_TYPES]] },
  bakeries: { pois: BAKERIES_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', BAKERY_TYPES]] },
  gasStations: { pois: GAS_STATIONS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', GAS_STATION_TYPES]] },
  clinics: { pois: CLINICS_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', CLINIC_TYPES]] },
  postOffices: { pois: POST_OFFICES_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', POST_OFFICE_TYPES]] },
  touristInfo: { pois: TOURIST_INFO_FILTER, hosted: ['in', ['get', 'subclass'], ['literal', TOURIST_INFO_TYPES]] },
};

/** Filter checkboxes in display order. Only the first `COLLAPSED_POI_OPTIONS` show until the user taps "See more". */
export const POI_OPTIONS: readonly (readonly [PoiFilter, string])[] = [
  ['events', 'Events'], ['attractions', 'Tourist attractions'], ['hotels', 'Hotels'], ['restaurants', 'Restaurants'],
  ['cafes', 'Coffee shops'], ['fastFood', 'Fast food'], ['bakeries', 'Bakeries'], ['bars', 'Bars'], ['markets', 'Markets'],
  ['museums', 'Museums'], ['worship', 'Places of worship'], ['touristInfo', 'Tourist info'], ['pharmacies', 'Pharmacies'],
  ['hospitals', 'Hospitals'], ['clinics', 'Clinics & doctors'], ['banks', 'Banks'], ['atms', 'ATMs'],
  ['postOffices', 'Post offices'], ['education', 'Education'], ['gasStations', 'Gas stations'],
];
export const COLLAPSED_POI_OPTIONS = 4;

/** Options to draw: all when expanded, otherwise the first few plus any selected option further down the list. */
export function visiblePoiOptions(selected: readonly PoiFilter[], expanded: boolean) {
  return expanded ? POI_OPTIONS : POI_OPTIONS.filter(([value], index) => index < COLLAPSED_POI_OPTIONS || selected.includes(value));
}

export function isPoiLayer(layer: LayerSpecification) {
  return POI_LAYER_IDS.includes(layer.id) || ('source-layer' in layer && layer['source-layer'] === 'poi');
}

/** The selected filters as a list without `'all'`; an empty list means everything is shown. */
export function selectedPoiFilters(selection: PoiFilterSelection): PoiFilter[] {
  return (typeof selection === 'string' ? [selection] : [...selection]).filter(filter => filter !== 'all');
}

export function filterEvents(events: UpcomingEvent[], poiFilter: PoiFilterSelection, eventType: EventTypeFilter) {
  const selected = selectedPoiFilters(poiFilter);
  if (selected.length > 0 && !selected.includes('events')) return [];
  return events.filter(event => eventType === 'all' || (event.eventType ?? 'OTHER') === eventType);
}

export function filterPoiStyle(style: StyleSpecification, filter: PoiFilterSelection): StyleSpecification {
  const selected = selectedPoiFilters(filter);
  const placeFilters = selected.flatMap(value => PLACE_FILTERS[value] ?? []);
  return {
    ...style,
    layers: style.layers.map(layer => {
      if (!isPoiLayer(layer)) return layer;
      // Density tiles contain totals for every category, so cannot represent filtered counts.
      const hidden = (selected.length > 0 && placeFilters.length === 0)
        || (placeFilters.length > 0 && layer.id.startsWith('poi-cluster'));
      const filtered = { ...layer, layout: { ...layer.layout, visibility: hidden ? 'none' as const : layer.layout?.visibility ?? 'visible' as const } };
      if (placeFilters.length > 0) {
        const hosted = 'source-layer' in layer && layer['source-layer'] === 'poi';
        const layerFilters = placeFilters.map(placeFilter => hosted ? placeFilter.hosted : placeFilter.pois);
        const layerFilter: FilterSpecification = layerFilters.length === 1 ? layerFilters[0] : ['any', ...layerFilters] as FilterSpecification;
        return { ...filtered,
          filter: 'filter' in layer && layer.filter ? ['all', layer.filter, layerFilter] as FilterSpecification : layerFilter };
      }
      return filtered;
    }),
  };
}
