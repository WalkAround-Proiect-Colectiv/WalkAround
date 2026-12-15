# Map feature

`MapScreen` renders the map at `/map` using the platform-specific `MapCanvas` implementation. It loads the configured map style, adapts its resources in `style.ts`, and exposes zoom, reset-north, and current-location controls. Once the map is ready, the page automatically requests foreground location permission and centers at zoom 15 on a location inside the Romania coverage. It does this again when the page regains focus. If permission or location is unavailable, the Romania overview remains available. Pressing the location control later recenters on the latest position without stopping the watcher. The watcher is removed when the map screen loses focus. Map loading and location failures stay visible on the map so users can retry.

The search field below the map accepts `latitude, longitude` coordinates or a place/POI name. Coordinate searches run when submitted and place a blue marker at the point only when it is within the configured Romania coverage rectangle. Place-name suggestions begin after two characters, are debounced while typing, and are loaded through `GET /api/places/search` on the Application API. The Photon adapter sends a hard bounding-box filter and `countrycode=ro`; it also checks returned coordinates and country codes, while the frontend checks coordinates again before display. This allows matching Romanian places such as a street named “Paris” in Cluj-Napoca while excluding results from Paris, France. Selecting a suggestion centers the map on it and places the same marker. The X control removes the marker. Double-clicking on web or double-tapping on native places the marker directly at the tapped point and fills in its coordinates; on web the gesture does not zoom the map. Search suggestions use the backend's configured provider, currently Photon, with an automatic server-side fallback to Nominatim when Photon fails (no frontend change; see the [place search README](../../../services/application-api/src/main/java/services/applicationapi/placesearch/README.md)).

POI and coordinate interaction uses two platform gestures: native and web support a long press, while web also supports a single click. The target check uses the 15-meter physical radius around the gesture, converts it to screen pixels using the current zoom and latitude, and clamps the hit area to 8–24 px. A hit places or selects a POI pin. When several POIs match the same area, the detail panel exposes Previous/Next buttons and an `n/m` counter to cycle through the nearby cluster. If no POI is close enough, the gesture falls back to a coordinate-only selection named "Selected location". Double-click/double-tap can place the marker directly, and the X control is the explicit marker-removal action.

## Location search history

Signed-in users see their search history when they focus the empty search field: **Recent searched locations** (the text they searched for, including `latitude, longitude` coordinates) and **Recent viewed locations** (search results they opened). Tapping a recent search runs it again; tapping a viewed location opens it from its saved coordinates without a new place search. Each section has its own **Clear** action. Places tapped on the map are not recorded, and signed-out users have no history.

`searchHistory.ts` holds the API calls and response parsing (covered by `tests/searchHistory.test.mjs`), `SearchHistoryPanel.tsx` draws the two sections, and `hooks/useLocationSearchHistory.ts` loads the history each time the field is focused and records searches and views without blocking the map. A failed history request only hides the panel. The history is stored by the Application API; see its [location search history README](../../../services/application-api/src/main/java/services/applicationapi/locationsearchhistory/README.md).

## Map filters

The features menu's **Map filters** entry opens `PoiFilters.tsx`, where users can tick one or more filters: **Events**, **Tourist attractions** and the place filters in the table below. **Show all** and **Reset filters** clear the selection.

The panel shows only the first four filters (Events, Tourist attractions, Hotels, Restaurants) at first, so it stays short however many filters exist. A **See more (N)** button lists the rest and becomes **See less**. A filter that is ticked stays visible while the list is collapsed, so the current selection is always on screen. `POI_OPTIONS` in `filters.ts` holds the options in display order with their labels, `COLLAPSED_POI_OPTIONS` sets how many show at first, and `visiblePoiOptions` picks the ones to draw. `MapScreen` keeps the selection as a `PoiFilter[]`; an empty list (or the single value `'all'`, which `PoiFilterSelection` still accepts) shows everything. `filters.ts` turns the selection into MapLibre layer filters (`filterPoiStyle`), which both map adapters apply to the POI layers. Several selected place filters are combined with `any`, so the map shows places matching at least one of them. Filtering runs only on the client and uses fields the POI tiles already carry, so it needs no backend change or SQL migration.

| Filter | Self-hosted `pois` layer (`subtype`) | Hosted OpenFreeMap `poi` layer (`subclass`) |
| --- | --- | --- |
| Hotels | `hotel`, `motel`, `hostel`, `guest_house` | same values |
| Restaurants | `restaurant` | `restaurant` |
| Coffee shops (`cafes`) | `cafe` | `cafe` |
| Markets | `supermarket`, `convenience`, `marketplace` | same values |
| Bars | `bar`, `pub` | same values |
| Pharmacies | `pharmacy` | `pharmacy` |
| ATMs (`atms`) | `atm` | `atm` |
| Hospitals | `hospital` | `hospital` |
| Education | `school`, `university`, `college`, `kindergarten` | same values |
| Museums | `museum` | `museum` |
| Places of worship (`worship`) | `place_of_worship` | same value |
| Banks | `bank` | `bank` |
| Fast food (`fastFood`) | `fast_food` | same value |
| Bakeries | `bakery`, `pastry`, `confectionery` | same values |
| Gas stations (`gasStations`) | `fuel` | `fuel` |
| Clinics & doctors (`clinics`) | `clinic`, `doctors`, `dentist` | same values |
| Post offices (`postOffices`) | `post_office`, `parcel_locker` | same values |
| Tourist info (`touristInfo`) | `information`, `viewpoint` | same values |

`subtype` is the OSM `tourism=*` or `amenity=*` value stored by the map importer. Camp sites are not counted as hotels. Cafés, bars and fast food are not counted as restaurants; cafés have their own **Coffee shops** filter (OSM `amenity=cafe`) and bars and pubs their own **Bars** filter. **Markets** covers supermarkets, convenience stores (`shop=*`) and open-air marketplaces (`amenity=marketplace`). **Pharmacies** is `amenity=pharmacy`; drugstores (`shop=chemist`) are not included. **ATMs** is `amenity=atm` only; banks are not included. **Hospitals** is `amenity=hospital`; clinics, doctors and dentists are under **Clinics & doctors**. **Banks** is bank branches; standalone ATMs are under **ATMs**. **Museums** is `tourism=museum`; museums are also part of **Tourist attractions**, which matches the wider `culture` category.

There is no airports filter. Airports are tagged `aeroway=aerodrome` in OSM, and the map importer only stores `amenity`, `tourism` and `shop` POIs, so the map tiles contain no airports. The Application API's `airports` table (filled by `scripts/airports_data`) has only large EU airports and no Romanian ones. Adding airports would need an importer change and a new map import.

The map importer (`services/map-data/importer/flex.lua`) stores a POI only if it has a name, except police stations. Most ATMs have no name in OSM, so a full Romania import holds only about 500 of them, and the **ATMs** filter shows just those. The panel says so. Showing every ATM would need a change to the importer and a new map import, not a SQL migration.

Parking and police have deliberately no filter: parking matters little to people walking, and police stations already have the **Nearby police stations** panel and its own markers.

To add another place filter, add its value to `PoiFilter`, its OSM types to `PLACE_FILTERS` and its label to `POI_OPTIONS` in `filters.ts`, and a one-line hint in `PoiFilters.tsx`.

Selecting any place filter (every option except **Events**) hides the zoom 10–14 POI cluster bubbles, because cluster counts include every category. Places therefore appear from zoom 15. Event pins stay visible only when **Events** is ticked or nothing is selected, and the **Event type** choice is shown in those cases. Ticking only **Events** hides all POI layers, as before. Tapping the map only selects POIs that are still drawn. Event pins follow the same zoom rule as individual POIs: the `event-pins-layer` has a `minzoom` of `EVENT_PIN_MIN_ZOOM` (15, defined in `config.ts`) on both the web and native adapters, so pins are hidden while the map is zoomed out and appear from zoom 15. The event popup is hidden together with its pin when the map is zoomed out below that level. Events are still loaded in the background; only their display depends on zoom. `tests/mapFilters.test.mjs` covers the filters.

## Shared location redirect

When a user taps a shared location card in the group chat, the app stores the coordinates, title, and description in an exported in-memory `mapRedirectState` and navigates to `/map` with a clean URL. This approach prevents infinite recentering loops if the user reloads the page. Upon mounting, `MapScreen` consumes and clears this state, automatically zooming to the shared coordinates. It suppresses the initial device auto-localization to prevent pulling the user away from the shared point. If the shared location has a valid name, the map triggers a background POI lookup to open the rich details panel (with photos and routing); otherwise, it falls back to a simplified pinned location panel.

## Route location names

The trip-planning and saved-routes interfaces use the Application API's public reverse-geocoding endpoint:

```text
GET /api/places/reverse?lat=46.7712&lon=23.6236
```

The endpoint resolves a readable Photon place name for route starts, destinations, intermediate stops, and saved-route destinations. Reverse lookups are limited to the configured Romania coverage rectangle (`19.5–30.0` longitude and `43.4–48.5` latitude) and Romanian results (`countrycode=ro`). Requests are cancellable so a stale lookup cannot overwrite a newer route point.

Names are display metadata only. Routing requests and saved-route payloads continue to use `lat`/`lng` coordinates. Known POI names are reused without another lookup; while a lookup is pending or unavailable, the UI shows a neutral fallback label instead of raw coordinates.

The web canvas still registers MapLibre's metric `ScaleControl` so it continues to update its scale calculation as the map moves. `mapCanvas.web.css` hides only that control's visual element. The native canvas has no scale control.

The map fills the screen. The former brand, preset-city strip, and footer are removed. The features menu remains a floating control at the top left with safe-area spacing. It opens vertically over the map without changing its layout. **Explore map** closes the panel, **Plan a trip** opens `/trip-plan`, **Calendar** opens `/calendar` (see [`src/calendar`](../calendar/README.md)), **Upcoming events** opens `/events` (passing the map centre as a fallback position; see [`src/events`](../events/README.md)), and **Account** (or **Sign in**) opens the corresponding page. Zoom, north, and current-location controls remain on the right. A compact, noninteractive badge near the bottom shows map-center coordinates and zoom without reserving map space; reporting and route overlays remain available.

The **Inbox** menu entry shows the authenticated user's unread count on its right side. A small reminder appears near the top when the map opens with unread notifications; it links to the inbox, can be dismissed, and disappears after the configured notification display interval. The count refreshes when the map regains focus and on live inbox signals. The reminder is suppressed while the features menu or route planner is open. See [`src/notifications`](../notifications/README.md) for the inbox API and live refresh flow.

The map connects to realtime dangerous-zone updates using `EXPO_PUBLIC_WS_URL` as the WebSocket service base URL, for example `ws://localhost:8083`. `MapScreen` appends `/ws/dangerous-zones` when opening the socket and removes any trailing slash from the configured base. For a physical device, use a reachable host rather than `localhost`.

When a route is started (`isNavigating`), `MapScreen` activates foreground turn-by-turn voice prompts through [`src/audio-directions`](../audio-directions/README.md) (`useAudioDirections`). Signed-in users hear start, approach (`<= 50 m`), immediate (`<= 15 m`), and arrival cues synthesized via `GET /api/v1/tts`, and can cycle the speaker button in the active route controls between all directions, **danger-zone alerts only** (warnings about danger zones ahead on the route, entering and leaving them), and off. Unauthenticated users can still navigate visually and see a **Sign in to hear audio directions** action in the navigation header.

## Nearby police stations

The features menu's **Nearby police stations** option requests a fresh foreground device position. It never substitutes the map centre or a cached/last-known position. Set `EXPO_PUBLIC_API_BASE_URL` in `frontend/.env.local` to the Application API origin (normally `http://localhost:8080`) and restart Expo; without it, the browser would send the API request to the Expo server instead. For browser testing, allow the Expo origin (normally `http://localhost:8081`) in the Application API CORS configuration. The compact panel starts with a 3 km radius, offers 1/3/5/10 km choices and Refresh/Retry, and explains permission denial, out-of-coverage positions, timeouts, service failures, and genuinely empty results separately.

`NearbyPolicePanel.tsx` owns the explicit lookup lifecycle. Changing radius or refreshing obtains a new position and cancels the previous request; leaving the map or closing the panel cancels pending work. `nearbyPolice.ts` follows every page of the public `/api/places/nearby?type=police` endpoint before publishing results, deduplicates OSM IDs, and sorts by straight-line distance. A failed later page is an error, not a partial list presented as complete.

The results have their own GeoJSON circle layer on both map adapters, including hosted basemaps and low zoom levels. Markers do not depend on loaded basemap POIs or existing POI filters. Selecting a marker or list entry uses the normal place-detail band and **Calculate Route** action with the station's exact coordinates. Police route starts use the live device position, or the successful search's device position if tracking is unavailable, never the map centre. The existing route is only replaced when the user explicitly calculates a new route.

The panel credits OpenStreetMap/ODbL and describes recorded data rather than promising every real-world police station. Search requires the Application API and its read-only `POI_DATABASE_*` connection to a completed local map import; it needs no sign-in or paid search provider. Tests in `tests/nearbyPolice.test.mjs` cover paging, sorting, cancellation, service failures, malformed responses, and the map-selection coordinate contract.

## POI photos, description and opening hours

For OpenStreetMap POIs (`osm:n/…`, `osm:w/…`, `osm:r/…`), the details card shows photos, a description and the raw OSM `opening_hours` value (one `;`-separated rule per line) when they are known. `PoiDetails.tsx` loads all three from `GET /api/places/details?id=osm:n/123`, which reads the POI's `opening_hours`, `description` (preferring `description:ro`) and `wikipedia` tags from `osm.features` over the read-only `POI_DATABASE_*` connection.

The photos are the images of the Wikipedia article linked by the POI's `wikipedia` tag (up to 20), so only Wikipedia-linked POIs (about 1,200 in Romania) get them. The Application API leaves out logos, coats of arms, maps, diagrams and scanned documents, so the row shows views of the place itself (see the [Application API README](../../../services/application-api/README.md)).
- **In the card:** they show at the top of the section as a horizontally scrolling row of 160×160 px thumbnails. Each fits the whole image without cropping. Under the row, a line such as "8 photos from Wikipedia · tap to enlarge" is shown.
- **Full-screen viewer:** tapping a thumbnail opens it at that photo.
  - It loads the larger version (`fullUrl`), falling back to the thumbnail if that fails.
  - It shows the photo's caption and a "Photo: Wikipedia" credit linking to that image's file page, with its author and licence.
  - When there are several photos, Previous/Next buttons (wrapping around) and an `n/m` counter page through them.
  - The X button, the back button or a tap on the backdrop closes it.

Only `https://` URLs are loaded, and a thumbnail that fails to load is dropped from the row. This is separate from the user-uploaded **Photos** section below it (see [`src/poiimages`](../poiimages/README.md)).

The description is the OSM `description` tag when present. Otherwise, if the POI has a `wikipedia` tag (`lang:Title`), the Application API fetches that article's short summary from Wikipedia's public REST API (`https://<lang>.wikipedia.org/api/rest_v1/page/summary/<title>`). It reuses the place-search timeout and keeps up to 500 results in memory; failed lookups are retried on a later request. The card credits the source, and a Wikipedia source links to the article (text under CC BY-SA).

The photos, description and opening hours sit in that order below the POI category. `MapScreen.tsx` only renders `<PoiDetails>` with a `details:<poi id>` key, so the component starts fresh for each selected POI and its key never clashes with the photos section's.

The request uses the signed-in session, like the other place lookups in this screen. The section stays hidden in these cases:
- signed-out users,
- curated (UUID) POIs,
- POIs with no photos, description or opening hours,
- any failed request,
- a map database imported before these columns were added (see [POI detail tags](../../../services/map-data/README.md#poi-detail-tags)).

## POI photos

For POIs from the self-hosted map, the POI details card includes a **Photos** section where signed-in users can view, add and delete photos. See [`src/poiimages`](../poiimages/README.md).
# Journal visits on the main map

When signed in, the main map loads visited cities from the private journal endpoint. Every journal trip contributes its destination city; selected journal day places contribute additional pins. Destination coordinates are resolved with the existing city search API. Pins use a journal cover thumbnail where available and open the related trip. At country zoom levels, bundled Natural Earth 1:50m outlines show country borders and translucent colors based on the number of distinct visited city names. The outlines fade out before street zoom so they do not obscure the detailed basemap. Signed-out browsing makes no journal request.

Both the main map and the private journal atlas show reference city dots independent of the user's journal. Tapping a journal pin on either map shows the shared city card with an **Open journal trip** action and an X button to dismiss it. The reference dots provide geographic context; journal pins are the interactive trip links.

Reference dots now cover major cities in other European countries, including several cities per country; Romania has no reference dots. Their names appear from zoom 5 on both maps. The main map also adds country names from the same OpenFreeMap place tiles used by the private journal atlas, so country labels remain available when panning outside the Romania map-data region.

The main map and journal atlas share one nine-step visit-count palette: three greens for 1–3 cities, three blues for 4–6, and three purples for 7–9 or more. The main map applies those same colors at partial opacity over its basemap; unvisited countries receive no overlay.

Romania is excluded from the main map's visit-color overlay, even when the journal has Romanian cities. Its journal pins still appear. The private journal atlas continues to color Romania according to its visited-city count.

The journal city card sits above the main map's bottom controls. The private journal atlas keeps its lower card position.

