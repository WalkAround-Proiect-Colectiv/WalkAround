# Upcoming events backend (SCRUM-35)

This feature lists upcoming events in the town the user is in and lets signed-in users mark events they are interested in. Marked events are synchronized with the calendar, which owns their in-app and email reminders. All endpoints require a signed-in user.

## In short

```mermaid
flowchart LR
	App["App: /events"] -- "lat, lng" --> API["Application API<br/>events module"]
	API -- "rounded position" --> OSM["OpenStreetMap Nominatim<br/>which town?"]
	API -- "only on cache miss" --> Serp["SerpApi<br/>Google Events"]
	API <--> DB[("Postgres<br/>town snapshots,<br/>marked events")]
	API -- "saved event" --> Calendar["Calendar activities<br/>reminders and live updates"]
```

- **Which events?** The backend finds the town that contains the user's position and shows the events Google Events lists for that town. There is no radius search: the provider only works per town.
- **When is the provider called?** Only when the town's list is not cached or is older than 24 hours. Lists are kept in memory and in the database, so restarts and repeat visits cost nothing.
- **What is stored?** One cached list per town (as JSON), a per-event cache of extra details (`event_details_cache`) so repeat views cost no provider searches, and the events users mark (`event_interests`).
- **Terms used below:** a *locality* is the town, city or commune from OpenStreetMap; its *locality key* looks like `RO/cluj/cluj-napoca`. An *event key* is a stable ID the backend computes for each event (see [Event keys and dates](#event-keys-and-dates)).

## Where to start

| Concern | Package / class | Main responsibility |
| --- | --- | --- |
| HTTP endpoints | [`controllers/EventsController`](controllers/EventsController.java) | Nearby list, event details and marking. Errors are mapped in `controllers/exceptionhandlers`. |
| Town lookup | [`service/locality`](service/locality) | Turn coordinates into the containing city, town or commune with OpenStreetMap Nominatim. |
| Event sources | [`service/source`](service/source) | `SerpApiEventSource` (live Google Events) or `RecordedEventSource` (saved responses, no API calls). |
| Cleaning results | `service/EventListBuilder`, `service/EventDateParser` | Parse dates, infer the missing year, drop past events and duplicates, sort by start time. |
| Caching | `service/EventsService` | Memory cache, then a per-town database snapshot, then the event source. |
| Event details | `service/EventDetailsService`, `service/EventDetailsEnrichmentService` | Merge cached list data, user interest and cached on-demand provider details into a presentation-ready DTO. |
| Marked events | `service/EventInterestService`, [`service/calendar`](service/calendar) | Save an event snapshot and synchronize its calendar entry. |
| Recommendations | [`recommendation`](recommendation) | Personalized event recommendations, interaction tracking (`event_interactions`), category classification, deterministic rule scorer, and AI tool/task integration. |
| Settings | [`configurations`](configurations) | `app.events.*` properties, HTTP clients with timeouts, scheduling. |

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/events/nearby?lat=&lng=` | Events for the town containing the position. `locality` is null when the position is not in any town; `stale` is true when an older cached list is served because the source failed. |
| `GET /api/events/details?localityKey=&eventKey=` | One merged event (`EventDetailsDto`), whether the signed-in user marked it (`interest` or `null`), the `enrichment` status (`COMPLETE`, `BASIC`, or `UNAVAILABLE`), and `attribution`. For a synchronized saved event, `interest.calendarActivityId` and `interest.calendarStartsAt` identify its exact calendar entry. Both are null when an older saved event has not yet been synchronized. |
| `GET /api/events/interests` | The user's marked events that have not passed. |
| `GET /api/events/recommendations?lat=&lng=&from=&until=&limit=` | Personalized upcoming events in the destination town, optionally filtered to `[from, until]` (`YYYY-MM-DD`) and capped by `limit` (`1`–`20`, default `10`). Returns `strategy` (`AI` or `RULES`), `interested` flags for saved destination events, and a short `reason` per item. |
| `PUT /api/events/interests` | Body `{ localityKey, eventKey }`. Marks an event and synchronizes it to the calendar in the same transaction. |
| `DELETE /api/events/interests/{eventKey}` | Removes a marked event and its calendar entry in the same transaction. |

## How a nearby request works

1. The position is rounded to two decimals (about 1 km) and reverse-geocoded with Nominatim. The result is cached in memory.
2. The town's event list is taken from memory if it is younger than `EVENTS_CACHE_TTL` (24 hours by default).
3. Otherwise the `event_locality_snapshots` row for the town is used if it is fresh. This survives restarts.
4. Otherwise the event source is called. For SerpApi this is two searches: `"Events in <town>, <county>"` and `"Events"` with the town as the search location. Testing showed these two wordings return different events, while paging (`start`) and date filters (`htichips`) returned the same results, so no further searches are made. Results are merged, cleaned, saved to the snapshot and returned.
5. If the source fails and an older snapshot exists, it is served with `stale: true`.

Whatever the provider returns for the town is shown. Google widens searches for small towns, so a town such as Florești returns Cluj-Napoca events; each event keeps its real address. Positions outside any town, or towns without results, get an empty list.

Concurrent requests for the same town share one fetch. Past events are also filtered when cached lists are read, so a list fetched in the morning hides events that ended later that day.

## Event keys and dates

The provider has no stable event IDs. An event key is the first 32 hex characters of a SHA-256 of the accent-free title, local start day and venue. The same event from both searches therefore gets the same key, and keys stay stable between refreshes.

List results have dates like `Nov 6, 8:00 PM` or `Feb 11` without a year. The next occurrence of that day (today included) is assumed, because the provider lists only upcoming events. Dates without a time are treated as all-day events. Times are interpreted in `EVENTS_TIME_ZONE` (`Europe/Bucharest`).

## Event details

`GET /api/events/details` merges data with precedence **provider details → cached locality list → user's saved interest snapshot**.

1. When an event is opened and extra details are not yet in `event_details_cache` (or have expired), `EventDetailsEnrichmentService` calls the provider once (single-flight per `eventKey`) and caches the result for `EVENTS_DETAILS_CACHE_TTL` (7 days by default).
2. Because `eventKey` is stable across daily list refreshes, repeat views of the same event cost **0** provider searches.
3. Failed or empty lookups are negative-cached for `EVENTS_DETAILS_FAILURE_TTL` (1 hour by default), and failures degrade gracefully (`enrichment: UNAVAILABLE`) while still serving the cached list or interest data.

## Marked events

`event_interests` stores a copy of the event (title, start, venue, address, description, image, first ticket link), so the Interested list works without calling the provider again.

When an event is marked, `EventInterestService` reuses `EventDetailsEnrichmentService`, so marking an event the user has already opened costs **0** extra searches. If the details request fails, or the provider has no details fixture, the cached list data is saved instead.

Each new or re-marked event is synchronized through `CalendarActivitySync` using the saved interest UUID as a stable source ID. It appears in the calendar as `upcoming_event`. Unmarking removes the corresponding calendar entry. Both writes use the same database transaction, and re-marking does not duplicate calendar entries. Calendar reminders start disabled; users enable in-app or email reminders on the calendar entry. Events saved before this integration are synchronized when they are marked again.

Event details resolve the calendar entry through the owner-scoped `CalendarActivityLookup` interface. The returned calendar ID and saved start instant are used for a direct link to the activity details modal, where reminder settings live. For an older interest without a calendar entry, the frontend repeats the idempotent mark request to synchronize it before opening Calendar.

Provider event data has a start instant but no end instant. An all-day event ends at the next local midnight in `EVENTS_TIME_ZONE`; a timed event uses `EVENTS_CALENDAR_DEFAULT_TIMED_DURATION` (one hour by default). Long title, description and location text is trimmed to the calendar's field limits before synchronization.

## Event recommendations & interaction history (SCRUM-64)

`GET /api/events/recommendations` personalizes upcoming events for a destination town using the reusable `ai/` engine (`RecommendationEngine`) and deterministic rules (`EventRuleScorer`), without making extra SerpApi searches on already-cached towns. `EventRecommendationServiceImpl.recommend` runs without an outer `@Transactional` so `EventsService.nearby(...)` persists cold town snapshots to `event_locality_snapshots` and DB connections are not held across Nominatim, SerpApi, and Ollama calls.

- **Interaction history (`event_interactions`, Flyway `V57`):**
  - `SAVED` is recorded in `EventInterestService.mark` only for new saves (idempotent re-marks do not duplicate `SAVED`), and `UNSAVED` is recorded in `EventInterestService.unmark` when an existing row is removed. Both evict the user's `"event-recommendations"` cache after transaction commit. Preference updates also evict cached user recommendations after commit (`UserPreferencesUpdatedEvent` → `AiCacheInvalidationListener`).
  - `VIEWED` is recorded server-side inside `EventDetailsServiceImpl.getDetails` in a separate `REQUIRES_NEW` transaction, deduplicated to at most one row per `(user_id, event_key, UTC day)`, and isolated in `try/catch` so tracking failures never break details lookups.
- **Categorization & rule scoring (`EventCategoryClassifier`, `EventRuleScorer`):**
  - Maps EN/RO accented and plain event metadata to `cultural_events.*` preference IDs (using tightened word forms to avoid false positives such as `"Târgu"`, `"booking"`, `"book tickets"`, and `"parcare"`) and a conservative `OUTDOOR` / `INDOOR` / `UNKNOWN` hint.
  - Ranks candidates by explicit preferences (`+3.0`), normalized active saves (`+2.0`, excluding self-double-counting), normalized past unsaved history (`+1.0`), destination save bonus (`+1.0`), normalized views (`+0.5`, hard-capped at `+1.0` per event), `indoor_outdoor` match (`+0.5`), and 30-day soonness (`0.0`–`0.2`).
  - Saved status is matched by `eventKey` alone (consistent with `/api/events/nearby`), so an event saved from a nearby town's list (e.g., Florești) still appears with `interested: true` and `inDestination = true` when viewing Cluj-Napoca. Saves from unrelated towns are never returned as candidates and feed category affinity only.
- **AI tools & validation (`EventRecommendationTools`, `EventRecommendationTask`):**
  - Tools read `userId` strictly from `ToolContext`, enforce `ownerUserId` scoping directly without traversing detached lazy `EventInterest.user` proxies, and cap payloads for fast local inference (up to 8 saved history items, 5 view categories, and 12 candidates using short `c1`..`cN` aliases).
  - `EventRecommendationResult` deserializes both `{"items":[...]}` and bare JSON arrays `[...]`, while `EventRecommendationTask.validate(...)` resolves aliases back to canonical event keys, drops unknown/duplicate keys, truncates reasons to 120 chars, and throws `AiValidationException` (triggering an uncached `Strategy.RULES` fallback) if zero valid AI items survive validation; partial AI results (≥ 1 valid item) still backfill remaining slots from rule ordering.
  - The prompt instructs the model to write friendly second-person reasons (`"you"`/`"your"`), and `validate(...)` filters out leaked internal IDs, field/tool names, or third-person `"the user"` / `"user has..."` phrasing by falling back to the event's rule reason.
  - When AI is disabled (`AI_ENABLED=false`), unreachable, times out, or fails validation, the endpoint falls back cleanly to `strategy: "RULES"`.

## Reminders

The calendar reminder scheduler is the only sender for saved event reminders. It creates durable inbox notifications and can send email according to the calendar entry's settings. The old event reminder job, Kafka topic, unseen endpoint and selector have been retired. Existing reminder columns in `event_interests` remain as inert legacy data so applied migrations and saved rows are preserved.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `EVENTS_PROVIDER` | `serpapi` | `serpapi` for live data, `recorded` to replay the responses in `src/main/resources/events/recorded/` (Cluj-Napoca, Bucharest, Brașov, Florești; recorded 2026-11-05). Use `recorded` for development and tests. |
| `EVENTS_SERP_API_KEY` | empty | The events feature's own SerpApi key, separate from `SERP_API_KEY` used by trip planning. The app starts without it; requests then return 503. |
| `EVENTS_CACHE_TTL` | `PT24H` | How long a town's list is reused before fetching again. |
| `EVENTS_TIME_ZONE` | `Europe/Bucharest` | Zone for the provider's local event times. |
| `EVENTS_CALENDAR_DEFAULT_TIMED_DURATION` | `PT1H` | Calendar duration for saved timed events without a provider end time. Allowed range: more than zero, up to one day. |
| `EVENTS_NOMINATIM_USER_AGENT` | `WalkAround-university-project/1.0 (upcoming events)` | Identifies the app to Nominatim, as its usage policy requires. |
| `EVENTS_DETAILS_ENABLED` | `true` | Turns on-demand provider enrichment for event details on or off. |
| `EVENTS_DETAILS_CACHE_TTL` | `P7D` | How long successful provider event details are cached in `event_details_cache`. |
| `EVENTS_DETAILS_FAILURE_TTL` | `PT1H` | Negative-cache duration after a failed or empty details lookup. |
| `EVENTS_DETAILS_TIMEOUT` | `PT8S` | Read timeout for on-demand event details calls. |

## Usage limits and attribution

- SerpApi's free plan allows 250 searches a month. A town costs two searches per cache period, opening an event's details costs at most one search per `EVENTS_DETAILS_CACHE_TTL` (7 days by default), and marking an event after opening it costs zero extra searches. The `recorded` provider uses none.
- The public Nominatim service allows at most one request per second for the whole app, requires caching and an identifying User-Agent, and must not receive exact personal positions. `NominatimLocalityResolver` serializes calls, caches results and sends rounded coordinates. See the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/).
- Responses include an attribution line for Google Events via SerpApi and OpenStreetMap; the app shows it under the list.

## Try it locally

1. Start Postgres and Kafka from the repository root: `docker compose up -d application-api-db kafka`.
2. In `services/application-api/.env` set `EVENTS_PROVIDER=recorded`. No SerpApi key is needed in this mode.
3. In `services/realtime-service/.env` set the same `JWT_SIGNING_SECRET`, `JWT_ISSUER` and `JWT_AUDIENCE` as the Application API.
4. Start the Application API and the realtime service with their `.env` values loaded (Spring Boot does not read `.env` files by itself; use your IDE's run configuration or export the variables first), then the frontend with `npm run web`.
5. Sign in, open the map's **Upcoming events** menu item, or go straight to `http://localhost:8081/events?lat=46.7712&lng=23.5899`. The `lat`/`lng` parameters are used when the browser does not share its location; these coordinates are in Cluj-Napoca, which has recorded data.
6. Mark an event, open its calendar entry, and enable its in-app or email reminders if wanted.

To use live data, set `EVENTS_PROVIDER=serpapi` and `EVENTS_SERP_API_KEY` to your own key. Each new town costs two searches; marking an event costs one.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `503 Events are temporarily unavailable` | `EVENTS_PROVIDER=serpapi` without `EVENTS_SERP_API_KEY`, an exhausted SerpApi quota, or Nominatim unreachable. Use `recorded` for development. |
| Empty list in `recorded` mode | Only Cluj-Napoca, Bucharest, Brașov and Florești have recordings; other towns return no events. |
| Old events missing from a recording | Past events are hidden. The recordings date from 2026-11-05, so they empty out over time; record new ones or use live mode. |
| No calendar reminder | Check that the calendar entry has in-app or email reminders enabled and that the calendar reminder scheduler is running. |
| `404 This event is no longer available` when marking | The town's cached list no longer contains the event, for example after a refresh. Reload the list. |

## Tests

| Test | What it checks |
| --- | --- |
| `EventDateParserTest` | List and details date formats, missing years, time ranges, invalid dates. |
| `EventListBuilderTest` | De-duplication across the two searches, past-event filtering, sorting, stable event keys. |
| `EventsServiceTest` | Memory cache, database snapshot after a restart, refresh after the TTL, stale fallback, no locality. |
| `RecordedEventSourceTest` | The recorded responses load and clean up as expected. |
| `EventsFlowIntegrationTest` | The HTTP flow against a real Postgres (Testcontainers): nearby list, marking, unmarking, sign-in required. Needs Docker; skipped without it. |
| `EventCategoryClassifierTest`, `EventInteractionRecorderTest`, `EventSignalCaptureHooksTest`, `EventRuleScorerTest`, `EventRecommendationToolsTest`, `EventRecommendationTaskTest`, `EventRecommendationServiceTest`, `EventRecommendationsControllerTest` | Unit tests for event categorization, daily `VIEWED` dedup, `SAVED`/`UNSAVED` capture & cache eviction, rule weights & `+1.0` view cap, short-alias tools, JSON/validation handling, orchestration, and HTTP validation. |
| `EventsRecommendationIntegrationTest` | Integration test against Testcontainers Postgres (`EVENTS_PROVIDER=recorded`, `AI_ENABLED=false`): cold-cache `event_locality_snapshots` persistence, `RULES` recommendations, locality scoping, `event_interactions` persistence, and auth/date validation. |

The unit tests need no Docker, and no test makes real SerpApi or Nominatim calls.
