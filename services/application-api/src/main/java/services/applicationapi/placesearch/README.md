# Place search and fallback provider

`GET /api/places/search` (suggestions for the map search field) and `GET /api/places/reverse` (readable names for route points) go through the `PlaceSearchProvider` interface. The event coordinate lookup (`EventCoordinatesResolverImpl`) uses the same interface. Nearby police and POI details (`NearbyPlaceService`) read the map database and Wikipedia and do not use this provider.

## Providers

| Class | Role | Notes |
| --- | --- | --- |
| `PhotonPlaceSearchProvider` | Main provider | `https://photon.komoot.io`, selected by `PLACE_SEARCH_PROVIDER=photon`. |
| `NominatimPlaceSearchProvider` | Fallback provider | OpenStreetMap Nominatim, `https://nominatim.openstreetmap.org`. |
| `FallbackPlaceSearchProvider` | Failover wrapper | Registered as the `@Primary` `PlaceSearchProvider` in `PlaceSearchConfiguration`. |

Features keep injecting `PlaceSearchProvider`; they receive the wrapper, so every current and future user of the interface gets the failover without code changes.

## When the fallback is used

Each call goes to Photon first. If Photon fails in any way (connection error, timeout, HTTP 4xx/5xx, unreadable or invalid response, or any other runtime exception), the same call is repeated once on Nominatim and its answer is returned. The warning in the log names only the exception class.

- A successful but empty answer is not an error, so it does not trigger the fallback.
- `InvalidPlaceSearchException` (bad input, e.g. a location outside the coverage area) is a client mistake and is never retried.
- If the fallback fails too, its `PlaceSearchUnavailableException` is thrown (HTTP 503 from the controller) with Photon's failure attached as suppressed.
- There is no circuit breaker: while Photon is down, every request tries Photon first, so it adds up to `PLACE_SEARCH_TIMEOUT` of latency before the fallback answers.

## What Nominatim returns

The fallback maps to the same `PlaceSearchResult(name, detail, latitude, longitude)` and applies the same rules as Photon: only places inside the Romania coverage rectangle (`19.5,43.4,30,48.5`) with country code `ro`, `detail` built as `street · city · state · country · kind`, reverse lookups limited to the coverage area and answered in English.

Differences to be aware of:

- Nominatim cannot bias results towards a point. The map view is sent as a non-bounded `viewbox` around `lat`/`lon` (size from the zoom level), which ranks nearby places first but does not exclude others.
- The public Nominatim usage policy allows at most one request per second, which the provider enforces, and does not officially support as-you-type search. This is acceptable for a fallback used only during Photon outages. For sustained use, point `PLACE_SEARCH_FALLBACK_BASE_URL` to a self-hosted Nominatim or another compatible instance.
- Result order, wording of names, and ranking can differ from Photon.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PLACE_SEARCH_FALLBACK_PROVIDER` | `nominatim` | Any other value (for example `none`) disables the fallback; Photon errors are then returned as before. |
| `PLACE_SEARCH_FALLBACK_BASE_URL` | `https://nominatim.openstreetmap.org` | Must use HTTPS. |
| `PLACE_SEARCH_FALLBACK_TIMEOUT` | `PT5S` | Connect and read timeout. |
| `PLACE_SEARCH_FALLBACK_USER_AGENT` | `WalkAround/1.0 (place search fallback)` | Identifies the app to Nominatim, as its policy requires. |

They bind under `app.place-search-fallback` (`PlaceSearchFallbackProperties`); the Photon settings under `app.place-search` are unchanged. No database migration is involved.

## Tests

From `services/application-api/` with Java 25: `./mvnw '-Dtest=FallbackPlaceSearchProviderTest,NominatimPlaceSearchProviderTest,PlaceSearchProviderWiringTest' test` (Windows: `mvnw.cmd`). They use mocks and `MockRestServiceServer`; no network or Docker is needed.
