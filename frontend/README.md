# Frontend

The frontend is an Expo SDK 58 / React Native application that targets iOS, Android, and web. Expo Router uses file-based routes in `src/app/`; those route files delegate to screens and feature code outside the route directory.

## Main Paths

- `src/app/`: route entry points. `/` is the landing page (Demo 1 "Sandbar" hero); `/map`, `/explore`, `/trip-groups`, `/journal` and `/account` are the five rooms; `/login`, `/register`, `/events`, `/recommendations` and `/preferences` are supporting screens.
- `src/theme/`: design tokens (`tokens.ts`), font loading (`fonts.ts`), `Text`/`TextInput` wrappers (`typography.tsx`) and shared primitives (`ui.tsx`: `Button`, `Card`, `Chip`, `RoomPage`). Use these instead of hard-coded colours. Young Serif is the display face, Hanken Grotesk the body face.
- `src/shell/`: `AppShell` renders the navigation around every room: a top bar on desktop (≥900px) and a bottom compass-pill dock with a room hub on mobile. A shield button opens the Safety tray (nearby police, report a dangerous area, call 112). `useShell()` exposes the shell offsets so screens can avoid the chrome.
- `src/landing/`, `src/explore/`, `src/journal/`: the landing page, the Explore hub (events, weather activities, safety) and the Journal. The Journal stores notes on the device only (AsyncStorage); nothing is synced to the backend.
- `src/map/`: shared map screen, camera configuration, basemap style builder, and separate MapLibre web/native renderer adapters.
- [`src/poi-comments/`](src/poi-comments/README.md): public POI discussions, signed-in posting, author-owned edits/deletion, and abuse reporting for identified map POIs.
- `src/audio-directions/`: foreground turn-by-turn voice narration (`expo-audio`), distance-based maneuver tracker, phrase builders, and authenticated `/api/v1/tts` playback adapters.
- `src/auth/`: Google sign-in button implementations, including a web-specific version.
- `src/login/`: session state, API transports, and account/login screens.
- `src/register/`: Google-backed registration API and registration screen.
- `src/config/environment.ts`: reads the public API URL and Google web/iOS client IDs.

The root layout wraps routes in `SessionProvider`. It attempts to restore a session at startup and refreshes a near-expired session when the app returns to the foreground. Protected API calls use the access token; the refresh credential is stored differently per platform:

- Native: SecureStore holds the refresh token.
- Web: the API sets an HttpOnly refresh cookie; requests include credentials.

## Configuration

Set these Expo public environment variables before starting the app:

- `EXPO_PUBLIC_API_BASE_URL`: base URL of the Application API, without a trailing slash.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: Google web OAuth client ID.
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`: Google iOS OAuth client ID; also used to derive the iOS URL scheme.
- `EXPO_PUBLIC_MAP_STYLE_URL`: optional absolute style JSON URL. Defaults to OpenFreeMap's hosted Liberty style for the prototype; no key is required. Backend and Google credentials are not required to browse `/map`.
- `EXPO_PUBLIC_SATELLITE_TILES_URL` / `EXPO_PUBLIC_SATELLITE_ATTRIBUTION`: optional raster `{z}/{x}/{y}` template and attribution for the Satellite basemap. The default is Esri World Imagery, which is a prototype convenience and needs a licence for production; point these at a licensed provider before shipping.
- `EXPO_PUBLIC_TERRAIN_TILES_URL`: optional Terrarium-encoded elevation tiles used for web 3D terrain and the Terrain basemap. Defaults to the public AWS Terrain Tiles.

Android application ID and iOS bundle identifier can be set with `ANDROID_APPLICATION_ID` and `IOS_BUNDLE_IDENTIFIER`. Native Google sign-in also requires the matching package/bundle identifiers and signing configuration to be registered with Google.

## Commands

Run these from `frontend/`:

```sh
npm install
npm run start
npm run web
npm run android
npm run ios
npm run lint
npm run typecheck
npm test
```

The Android and iOS commands launch Expo for the selected platform. Google Sign-In uses a native module, so native testing may require an Expo development build rather than Expo Go. See the local `AGENTS.md` for the workspace's Expo-specific implementation rules.

## Map Prototype

From this directory, run `npm install` and `npm run web`, then open `/map` at the URL printed by Expo. On Windows PowerShell, use `npm.cmd` / `npx.cmd` if the script execution policy blocks the `.ps1` launchers. The root route opens the map without signing in; the account icon leads to the existing authentication flow.

The prototype uses MapLibre GL JS on web and MapLibre Native on Android/iOS. Both consume the same OpenFreeMap vector style, which `buildMapStyle` in `src/map/style.ts` re-skins per basemap. A "Map styles" button in the tools column switches between four options, and the choice is remembered on the device:

- **WalkAround** (default): the warm palette from the redesign (sand land, soft teal water, cream roads).
- **Roads**: the stock OpenFreeMap street styling.
- **Satellite**: raster aerial imagery with the vector labels and roads on top.
- **Terrain**: the vector style softened with a hillshade for relief.

The "3D" toggle tilts the camera to 62°. On web it also enables real terrain (exaggeration 1.35), a sky/horizon, a soft hillshade on the flat-colour basemaps, and extruded buildings at high zoom. Native MapLibre has no terrain or sky support, so native 3D is a tilted camera with extruded buildings and hillshade only. When a route is calculated on web, it is drawn start-to-end as a short animated preview (skipped under `prefers-reduced-motion`); a tool button replays it. Zoom-dependent feature visibility comes from the style and tile data, so buildings are not expected at country scale.

The camera initially fits a rectangular Romania coverage area. Country/city presets, pan, pinch/scroll zoom, zoom buttons, north reset, and foreground-only location centering are available. The search field below the map accepts `latitude, longitude` or a place/POI name. Coordinates place a blue marker on submit; place suggestions appear as the user types and are selected from a list. A long press or web single click selects a POI and places a pin. POI targeting uses a 15-meter, zoom-aware hit area bounded to 8–24 screen pixels. Multiple nearby POIs can be cycled from the detail control with Previous/Next buttons and an `n/m` counter. Coordinates can be entered directly, while web double-click or native double-tap places the marker at the tapped point; the X control removes the selected marker. If the gesture is not close enough to a POI, it falls back to selecting the coordinate-only location. Place search goes through the Application API's `GET /api/places/search` endpoint. Location is requested only when the user presses the location button; denial or positions outside the coverage rectangle show an error without preventing manual browsing. This rectangle includes some neighboring territory and is not an exact country boundary. Camera movement and resizing let MapLibre choose visible tiles and nearby cache/prefetch tiles; no whole-country dataset is downloaded. The renderer may retain previously viewed tiles in its normal cache; this is not offline-pack support.

Trip planning displays reverse-geocoded names for the route start, destination, intermediate stops, and saved-route destinations. The frontend requests `GET /api/places/reverse?lat=...&lon=...` through the Application API and keeps `lat`/`lng` values as the source of truth for route calculation and saved-route selection. Existing selected POIs reuse their known name, and failed or pending lookups use neutral labels such as `Looking up location...` or `Selected destination`; raw coordinates are not shown as the user-facing label.

The hosted source has worldwide coverage and manual panning is not geographically restricted; Romania is the initial focus, not a tile-download boundary. Zoom is limited to 4-18. The footer reports camera latitude, longitude, and zoom. Map loading, style timeout, resource errors, and retry states are included. Attribution is supplied by the tile source and remains available through the map attribution control.

### Native Builds

MapLibre Native cannot run in Expo Go. Build a development client after installing dependencies and applying the configured MapLibre/location plugins:

```sh
npx expo run:android
# On macOS with Xcode:
npx expo run:ios
```

Android requires its SDK/emulator or a connected device; iOS local builds require macOS. Web can be tested independently on Windows. The native adapters are typechecked, but native device rendering and permission prompts still require device/emulator testing.

### Worker Assets and Self-Hosting

MapLibre GL JS 6 requires a module worker. The install/start scripts copy its version-matched worker and shared bundle into the ignored `public/maplibre/` directory, served from the same origin. Run `node scripts/prepare-map-assets.mjs` before a direct `npx expo export --platform web` or after changing the renderer version. Deploy the exported worker assets with the app; root-relative `/maplibre/` URLs currently assume root-path hosting.

The self-hosted alternative is implemented in [the map-data module](../services/map-data/README.md): a dedicated PostGIS database, full regional osm2pgsql import, regional replication-diff updates, a Flyway-managed tile function, Martin, local glyphs, and a matching style. It needs a running Docker engine and a verified import before use; hosted OpenFreeMap remains the default during rollout.

For per-developer setup, follow the [team quick start](../services/map-data/README.md#team-quick-start). Its `connect` command verifies the local map and updates only the map URL in frontend `.env.local`, preserving other auth/API settings. Each colleague imports a separate local database; no database contents are distributed through Git.

After following the map-data setup, set `EXPO_PUBLIC_MAP_STYLE_URL=http://localhost:3001/style.json` in the frontend's local environment and restart Expo. Use an accessible LAN/emulator host instead of localhost on other devices. The frontend resolves source URLs, tile templates, glyphs, and sprites against the style response URL, preserving MapLibre placeholders. The self-hosted `features` vector layer is not OpenMapTiles-compatible; use its supplied style, not Liberty or a raw Martin tile URL. Glyphs are served locally and the supplied style needs no sprites. Expect less complete styling than the hosted prototype, particularly around coastlines and detailed transport ordering.

The self-hosted style now has a separate `/tiles/pois/{z}/{x}/{y}` source with a `pois` vector layer. It draws reviewed canonical POIs plus unmatched OSM fallback points; the old basemap POI style layers are no longer drawn separately. Category colors distinguish points, and labels appear at closer zooms. Tap/click a marker or label to open a full-width detail band with its name, category, sources, attribution, and licenses. Close or tap empty map to dismiss it. The adapters accept only the public POI contract and render provider text without HTML.

Canonical POIs appear only after eligible source records have been explicitly reconciled/reviewed in map-data; migration/startup does not fetch providers or create production demo data. The manual `node services/map-data/manage.mjs reconcile-pois` command processes stored records only. With an empty canonical dataset, existing OSM points still render from the POI source. The hosted OpenFreeMap fallback remains available but does not implement this private map-data tile contract. See the [POI publication rules](../services/map-data/README.md#published-pois-and-map-behavior) before interpreting missing or duplicate markers.

Offline map downloads, Valhalla routing, H3 reports, and background location remain out of scope. Elevation is used only for the optional web 3D/Terrain views described above. Tile import/update operations belong to the separate map-data module.

### Verification

Run `npm run lint`, `npm run typecheck`, and `npm test`. Map tests cover preset coordinates, zoom ranges, coverage validation, and the non-mutating `buildMapStyle` output for each basemap. Browser checks should cover Romania/city views, z14 to z15 zoom, dragging and resize, each basemap, the 3D toggle, location grant/denial/out-of-area handling, failed loading/retry, and visible attribution. Inspect network traffic for viewport-related `z/x/y.pbf` requests rather than a full regional download. Native runtime coverage remains separate from web browser verification; native fonts and AsyncStorage need a development build rather than Expo Go.

## Visual Design

The shared theme is the "Postcard" direction: warm pastel surfaces (cream, peach, sky, blush, mint) with a deep teal primary (`#0A656B`), a magenta route (`#C81E7A`) and amber stops. Cards are very rounded, touch targets are at least 44px, and the Safety action is reachable from every room. Danger and report colours stay red. Take new values from `src/theme/tokens.ts` rather than adding hex codes.

### Icons

- Prefer icons with rounded corners (Lucide is used throughout).
- Use a simple, cartoonish style for icons representing dangerous-area report types.

## Map Direction (planned)

Initial map coverage focuses on Romania to keep map data, storage, and memory requirements manageable. Aim to make country coverage data-driven, so neighboring countries can be added mostly by supplying additional map data rather than introducing country-specific application logic (`ROMANIA_BOUNDS`, `PLACES` and `isInCoverage` in `src/map/config.ts` are currently Romania-only). Use OpenStreetMap for underlying map features such as POIs, streets, and roads; the separate map-data pipeline performs an initial PostGIS import with `osm2pgsql` and supports weekly regional replication-diff updates.

Use MapLibre GL to render tiles supplied by the planned Martin tile server. Martin serves map data; MapLibre GL renders it. Load tiles for the visible map area rather than loading the full country dataset into app memory. Represent dangerous-area reports with H3 cells instead of ad hoc circles, choosing a resolution that communicates their coverage clearly.

Valhalla is the planned routing engine. Routing should account for report severity: lower-risk areas may warrant a warning, while higher-risk areas can influence route choice. Keep this behavior behind a clear routing API and verify the required Valhalla costing/integration approach when implementing it. GraphHopper is an alternative previously proposed for user-weighted hazard routing; do not switch routing engines without revisiting the decision with the team.

### Icons

- Prefer icons with rounded corners.
- Use a simple, cartoonish style for icons representing dangerous-area report types.

### Shared Design Reference

Use the [WalkAround Figma file](https://www.figma.com/design/2ioH2AXPaJgpHuhT7ArsQZ/Walkaround?node-id=13-151&t=oYchqovdhky94ITE-1) as the starting point for the app's visual design, including its comments. Design each feature to follow the shared theme, palette, and icon style where practical.

### Logo

The logo concept is a relaxed traveler exploring the world with WalkAround.
