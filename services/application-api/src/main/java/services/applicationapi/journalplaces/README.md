# Places to visit in journal trips (backend)

Lets the owner of a private journal trip search for restaurants, museums, attractions and similar places, save them in the trip, and open them on the application map. The screen is described in the [frontend README](../../../../../../../../frontend/src/journalplaces/README.md).

## How a search works

1. The user types a name, for example `castelul bran`.
2. `PhotonPlaceTextSearch` asks [Photon](https://photon.komoot.io), the OpenStreetMap search the app already uses. It returns up to 40 matches in Romania and prefers places near the trip's city. The city's position is looked up once and kept in memory.
3. `MapPlaceRepository` looks up those OpenStreetMap ids in the **map database** and keeps only places the map draws and that are worth visiting (`VISITABLE_TYPES`).
4. The first 10 are returned.

Step 3 is what guarantees that every place can be shown on the map. When a place is added, the API reads its name, type and coordinates from the map database again; the client sends only the id and the address text.

Streets, towns and similar results are excluded in the Photon request. Asking Photon only for wanted types does not work: it lists Bran Castle as a building, so it would disappear.

## Rules

- Only the trip's owner can see or change its places. Other users get 404, as for a missing trip.
- Places can be searched and added only for trips in Romania (`RO`), because the map covers only Romania. If the trip's country changes later, saved places stay and can be removed.
- A place can be saved once per trip. Adding it again returns the saved one.
- A trip can have up to 50 places. The trip row is locked while adding, so simultaneous requests cannot pass the limit.
- Deleting a trip deletes its places.

## Endpoints

All need a signed-in user. Responses are not cached.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/journal/trips/{tripId}/places` | Saved places, oldest first |
| GET | `/api/journal/trips/{tripId}/places/search?q=` | Suggestions; `q` has 2 to 120 characters |
| POST | `/api/journal/trips/{tripId}/places` | `201` when added, `200` when it was already saved |
| DELETE | `/api/journal/trips/{tripId}/places/{placeId}` | `204`, or `404` when it is not in the trip |

```json
{ "poiId": "osm:n/10603806296", "address": "Piața Unirii 30, Cluj-Napoca, Cluj" }
```

Errors: `400` invalid input or a place that is not on the map, `404` unknown trip, `409` trip outside Romania or limit reached, `503` Photon or the map database is not reachable.

## Data

Flyway V58 creates `journal_places` in the application database. Name, type and coordinates are copies, so a saved place still works after the map data is imported again.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `POI_DATABASE_URL` | empty | Map database, **required for search and add**. Locally `jdbc:postgresql://localhost:5435/map` |
| `POI_DATABASE_USERNAME` | `map_tiles` | Read-only map user |
| `POI_DATABASE_PASSWORD` | empty | `MAP_TILES_PASSWORD` from `services/map-data/.env` |
| `JOURNAL_PLACES_PHOTON_URL` | `PLACE_SEARCH_BASE_URL` | Photon server, HTTPS only |
| `JOURNAL_PLACES_TIMEOUT` | `PT5S` | Timeout of one Photon request |
| `JOURNAL_PLACES_MAX_RESULTS` | `10` | Results per search (1 to 20) |
| `JOURNAL_PLACES_MAX_PER_TRIP` | `50` | Saved places per trip |

## Limits to know about

- Places come from OpenStreetMap. Some known sights are missing as map points; Peleș Castle, for example, is found as "Muzeul Național Peleș".
- Parks are not points on our map, so they cannot be added.
- There is no fallback when Photon is down. Saved places still load.

## Tests

From `services/application-api` with Java 25 and Docker running:

```sh
./mvnw '-Dtest=PhotonPlaceTextSearchTest,JournalPlacesFlowIntegrationTest' test
```

The flow test uses a real PostGIS database and replaces only Photon. Without Docker it is skipped, not passed.
