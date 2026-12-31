# Application API

This Spring Boot service owns account registration, login/session issuance, JWT-protected user endpoints, weather-aware activity recommendations, and persistence. It is an independent Maven application; it is not started by the root Docker Compose file.

## Request Flow

1. The frontend obtains a Google ID token and sends it to the API.
2. The API verifies the token with the configured Google decoder, then maps the Google provider subject to a WalkAround user.
3. Login creates a short-lived access JWT and a longer-lived refresh session. The refresh token is returned to mobile clients and stored in SecureStore, or set as an HttpOnly cookie for web clients.
4. Refresh rotates the token. PostgreSQL stores only the refresh-token hash, and logout revokes the associated session.
5. Authenticated requests send the access JWT as a Bearer token; Spring Security validates issuer, audience, expiry, and token use.

## Main Endpoints

- `POST /api/registrations/google`: register a Google identity; returns `201` for a new account.
- `POST /api/sessions/google`, `/refresh`, `/logout`: web session endpoints using an HttpOnly cookie.
- `POST /api/mobile/sessions/google`, `/refresh`, `/logout`: mobile session endpoints using a refresh token in JSON.
- `GET /api/users/me`: return the current authenticated user's profile.
- `GET`, `PUT /api/users/me/preferences`: read and replace the current authenticated user's preferences catalog selections. See the [preferences guide](src/main/java/services/applicationapi/preferences/README.md).
- `/api/journal/trips`: owner-only private journal CRUD and personal-plan imports; `GET /api/trip-plans?page=0` lists personal saved plans for the picker. See the [journal guide](src/main/java/services/applicationapi/journal/README.md).
- `/api/journal/trips/{tripId}/places`: places to visit in a private journal trip, found with Photon and checked against the map database. See the [journal places README](src/main/java/services/applicationapi/journalplaces/README.md).
- `/api/poi-comments`: public POI comment reads, authenticated posting, author-owned updates/deletion, and abuse reporting. See the [POI comments guide](src/main/java/services/applicationapi/poicomments/README.md) for identity, pagination, moderation, and tests.
- `/api/events/...`: upcoming events near the user, marked events, and reminders. See the [events README](src/main/java/services/applicationapi/events/README.md).
- `/api/poi-images...`: photos users attach to map POIs, stored in ImageKit. See the [POI photos README](src/main/java/services/applicationapi/poiimages/README.md).
- `GET /api/places/search?q=...&lat=...&lon=...&zoom=...`: public place/POI search; the configured provider returns suggestions biased toward the current map view and restricted to the downloaded Romania coverage. The Photon adapter sends a hard bounding-box filter (`19.5,43.4,30,48.5`) and `countrycode=ro`, then validates each returned coordinate and country code before exposing it. This lets a local feature such as a street named “Paris” appear while excluding the Paris in France. The frontend applies the same coverage check as a final guard. The bounding box represents the map's configured coverage extent; the country filter excludes results from other countries within the rectangle.
- `GET /api/places/reverse?lat=...&lon=...`: public reverse geocoding for a route point. The service validates the coordinate, queries Photon with the same Romania bounding box and `countrycode=ro` restrictions, and returns the first matching place name/detail or no result. The endpoint is intentionally unauthenticated so the public map and route-planning screens can resolve display names.
- `GET /api/places/nearby?type=police&lat=...&lon=...&radiusMeters=3000&page=0`: public nearby police lookup against the imported OSM PostGIS database, not Photon or a paid provider. Positions must be inside the Romania coverage rectangle; radius is 1-10000 meters (default 3000). Returns `{items,nextPage}` with up to 50 records per page, nearest first, and a nullable next page. Records contain an OSM ID, name (or `Police station`), latitude, longitude, and geographic straight-line `distanceMeters`. Results are independent of zoom, tile visibility, and weather. Database failure returns 503, not an empty list; responses use `Cache-Control: no-store`.
- `GET /api/places/details?id=osm:n/123`: optional details of an OpenStreetMap POI selected on the map. The id must look like `osm:n/…`, `osm:w/…` or `osm:r/…`; anything else, including curated UUID POIs, returns 400. Returns `{id, openingHours, description, descriptionSource, descriptionUrl, photos}`. Every field except `id` is nullable, and `photos` is always a list, possibly empty. `openingHours` is the raw OSM `opening_hours` value. `description` is the POI's OSM description (`descriptionSource: "OpenStreetMap"`). If there is none and the POI has a `wikipedia` tag, it is the short summary of that Wikipedia article instead (`descriptionSource: "Wikipedia"`, with the article link in `descriptionUrl` for attribution). `photos` lists the photos of the place shown in the linked Wikipedia article, in page order, at most 20. Each entry is `{thumbnailUrl, fullUrl, caption, source: "Wikipedia", sourceUrl}`:
  - `thumbnailUrl` is a 500 px thumbnail for the card, and `fullUrl` the largest size Wikipedia offers for the full-screen view.
  - `caption` is the article's caption text, shortened to 300 characters.
  - `sourceUrl` is that image's own Wikipedia file page, which shows its author and licence.

  They come from Wikipedia's `media-list` API. Images that Wikipedia marks as hidden from its gallery, videos and duplicates are skipped. `WikipediaPlaceMediaProvider.showsPlace` also keeps only images that look like photos of the place:
  - only JPEG/WebP files are kept (logos, coats of arms, maps and diagrams are almost always SVG, PNG, GIF or TIFF);
  - a file whose name or caption mentions a scan, such as a document, diploma, letter, manuscript, book cover, map, banknote, coin, stamp, signature, portrait or chart, is dropped (Romanian and English, ignoring diacritics);
  - a file whose name mentions an emblem (coat of arms, flag, logo, seal) is dropped. A caption mentioning an emblem doesn't count, because facade photos often mention the coat of arms on the building.

  It is a heuristic: in a test on 11 Romanian articles it kept 83 of 94 images and dropped only logos, coats of arms, diagrams, a banknote, an old map and scanned documents. It can't tell a photo of the place from a photo of somewhere else that the article also shows. If the photo list can't be loaded, the summary's lead image is returned as the only photo, if it passes the same check. Only `https://` URLs on `upload.wikimedia.org` or `thumb.wikimedia.org` are returned. Wikipedia is asked whenever the POI has a `wikipedia` tag, so a POI with its own OSM description can still get photos. Values come from `osm.features` columns filled by the map importer; see [POI detail tags](../map-data/README.md#poi-detail-tags). A database failure, or a map database imported without these columns, returns 503.
- `/api/location-search-history`: the signed-in user's recent searched and viewed map locations. See the [location search history guide](src/main/java/services/applicationapi/locationsearchhistory/README.md).
- `GET /api/v1/recommendations/activities`: return nearby activities suited to the current weather (public, no authentication required). 
- `GET /api/v1/tts?text=...`: synthesize spoken turn-by-turn route instructions as `audio/wav` via the local Piper TTS container (requires authentication). See the [TTS README](src/main/java/services/applicationapi/tts/README.md).

Web session endpoints also check the request Origin. CORS is restricted to configured allowed origins. The API is stateless for access-token authentication.

## Persistence and Configuration

Flyway migrations in `src/main/resources/db/migration/` create `users`, `user_identities`, `refresh_sessions`, and the activity recommendation tables `activity_category` and `weather_activity_rule`, along with their seed rules. Configure a PostgreSQL datasource with Spring Boot's `spring.datasource.*` properties, for example through `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD`.

The checked-in `src/main/resources/application.yaml` contains the service defaults and binds environment overrides. The API binds settings under `app.login`, `app.registration`, and `recommendation`; environment-variable equivalents use the `APP_LOGIN_...` and `APP_REGISTRATION_...` prefixes. Configure at least:

- Login: `signing-secret`, `issuer`, `audience`, access/refresh token TTLs, allowed origins, cookie security, and cookie name.
- Registration: Google client IDs, JWK set URI, issuers, and allowed origins.
- Place search and reverse geocoding: `PLACE_SEARCH_PROVIDER`, `PLACE_SEARCH_BASE_URL`, `PLACE_SEARCH_TIMEOUT`, and `PLACE_SEARCH_MAX_RESULTS`. The current provider is Photon; search and reverse-geocoding requests go through this API so the provider can be replaced centrally. Photon filtering uses the Romania coverage rectangle and ISO country code `ro`; update these filters if the downloaded map coverage changes. Wikipedia lookups for place details also use `PLACE_SEARCH_TIMEOUT`; they need no API key or other setting. Like the other outside services, they sit behind an interface: `NearbyPlaceService` only uses `PlaceMediaProvider`, which offers `sourceName()` (the credit shown in the app), `summary(tag)` and `photos(tag)`. Its only implementation, `WikipediaPlaceMediaProvider`, calls `https://<lang>.wikipedia.org/api/rest_v1/page/summary/<title>` and `.../page/media-list/<title>`: two requests the first time a POI is opened. It accepts only plain language codes (such as `ro` or `en`) so map data cannot choose another host. It keeps up to 500 summaries and 500 photo lists in memory, including missing articles; failed requests are not cached, so they are retried later. A different source, such as Wikimedia Commons or a recorded, offline provider, can be added as another `PlaceMediaProvider` implementation without changing the service. If Photon fails for any reason (timeout, HTTP error, invalid response), the same request is automatically repeated on a fallback provider (OpenStreetMap Nominatim, `PLACE_SEARCH_FALLBACK_*` settings); search, reverse geocoding and the event coordinate lookup all get this through the shared `PlaceSearchProvider`. See the [place search README](src/main/java/services/applicationapi/placesearch/README.md).
- Text-to-speech (audio directions): `TTS_PROVIDER` (`piper`), `TTS_BASE_URL` (`http://localhost:5000`), `TTS_TIMEOUT` (`PT5S`), `TTS_MAX_TEXT_LENGTH` (`200`), and `TTS_CACHE_MAX_ENTRIES` (`500`).
- Recommendations (all optional, defaults shown; see `.env.example`):
  - `RECOMMENDATION_DEFAULT_RADIUS_METERS` (`2000`), `RECOMMENDATION_MAX_RADIUS_METERS` (`5000`)
  - `RECOMMENDATION_DEFAULT_LIMIT` (`15`), `RECOMMENDATION_MAX_LIMIT` (`50`)
  - `RECOMMENDATION_CACHE_TTL` (`PT15M`): weather cache lifetime
  - `OPEN_METEO_BASE_URL` (`https://api.open-meteo.com`), `OPEN_METEO_TIMEOUT` (`PT5S`)
  - `POI_DATABASE_URL`, `POI_DATABASE_USERNAME` (`map_tiles`), `POI_DATABASE_PASSWORD`: a read-only JDBC connection to the `map-data` PostGIS database. Locally it is exposed on host port `15434`, for example `jdbc:postgresql://localhost:15434/map`. If `POI_DATABASE_URL` is empty, the main datasource is used.

Nearby police, place details and recommendations share this read-only POI connection pool. Set the `POI_DATABASE_*` values to the actual local map database; the main Application API database normally has no `osm.features` table. No new schema migration is required. Nearby lookup includes all recorded `amenity=police` points within the radius, including area-centroid representations, but cannot guarantee real-world completeness or identify duplicate OSM objects as one physical station. Older imports may omit unnamed stations; see the map-data guide before planning a controlled data rebuild.

`signing-secret` must be Base64-encoded random bytes with at least 32 decoded bytes. Do not commit credentials or secrets. Supply credentials and environment-specific values through the runtime environment or an external configuration source.

## Run and Test

Use Java 25. From `services/application-api/`:

```sh
./mvnw spring-boot:run
./mvnw test
```

On Windows, use `mvnw.cmd` in place of `./mvnw`. Tests include database-backed integration coverage using Testcontainers, so Docker must be available for those tests.
