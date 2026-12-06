# Location search history (SCRUM-65)

Stores, per signed-in user, the map locations they recently searched for and the search results they actually opened. The map shows both lists under the search field (see the [map README](../../../../../../../../frontend/src/map/README.md#location-search-history)).

## Sections

| Section | Table (Flyway V42) | What is stored |
| --- | --- | --- |
| Recent searched locations | `location_searches` | The text the user searched for, as typed: a place name, or `latitude, longitude` coordinates. |
| Recent viewed locations | `location_views` | A search result the user opened: its name, detail line, latitude and longitude. |

- Each section keeps the newest `MAX_ENTRIES` (10) rows per user; older rows are deleted in the same transaction as the new one.
- Searching for the same text again (ignoring case and repeated spaces) or opening the same place again moves the existing row to the top instead of adding a duplicate.
- Viewed coordinates are rounded to 6 decimals (about 10 cm), so the same result always matches its earlier row.
- Rows belong to `users(id)` and are deleted with the user. Only search results are recorded as viewed; places tapped on the map are not.

## API

Every endpoint requires a Bearer access JWT; the owner comes from the token, never from the request. Responses are not cached.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/location-search-history` | `{ searches: [{ id, query, searchedAt }], views: [{ id, name, detail, latitude, longitude, viewedAt }] }`, newest first. |
| POST | `/api/location-search-history/searches` | Body `{ "query": "Cluj" }`. `204`. |
| POST | `/api/location-search-history/views` | Body `{ "name": "Piața Unirii", "detail": "Cluj-Napoca", "latitude": 46.7697, "longitude": 23.5897 }`; `detail` is optional. `204`. |
| DELETE | `/api/location-search-history/searches` | Clears the recent searches. `204`. |
| DELETE | `/api/location-search-history/views` | Clears the recently viewed locations. `204`. |

Search text and names are trimmed, limited to 200 characters (details to 300) and may not contain control characters. Coordinates must be within -90..90 and -180..180. Invalid input returns `400`, a missing or invalid token `401`, unexpected failures a logged, generic `500`, all as `ProblemDetail`.

## Where to start

| Class | Responsibility |
| --- | --- |
| `controllers/LocationSearchHistoryController` | Endpoints; reads the user ID from the JWT subject. |
| `controllers/LocationSearchHistoryExceptionHandler` | Maps errors to client-safe problem responses. |
| `service/LocationSearchHistoryServiceImpl` | Validation, normalization, and keeping only the newest entries. |
| `repository/JdbcLocationSearchHistoryRepository` | `NamedParameterJdbcTemplate` queries; every query is scoped by `user_id`. |

## Tests

From this service, with Java 25: `./mvnw '-Dtest=LocationSearchHistory*Test' test` (Windows: `mvnw.cmd`). `LocationSearchHistoryServiceTest` covers validation and normalization without Docker. `LocationSearchHistoryFlowIntegrationTest` boots the API against PostgreSQL (Testcontainers) and checks recording, de-duplication, the 10-entry limit, per-user isolation, clearing and rejected requests; it needs Docker and is skipped without it.
