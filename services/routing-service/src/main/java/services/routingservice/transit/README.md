# Public transport routes (SCRUM-53)

Finds journeys between two points using the vehicles the user chose (bus, tram, metro, train), leaving now. Walking routes are a separate feature (`routecalculation`) and are not used or changed here.

## How it works

1. The app sends the search to the Application API, which forwards it here with the user's access token. Signing in is required.
2. `TransitRouteService` answers an identical search from memory for one minute, unless one of its journeys has already left. Otherwise it counts the search towards the daily limit and asks the provider.
3. `TransitousProvider` calls [Transitous](https://transitous.org), a free journey planner that combines the timetables published by transport operators (and live delays where it has them). It drops cancelled journeys and journeys with a vehicle that was not chosen.
4. At most three journeys are returned. Each is a list of walking and riding parts with stops, times, operator and the path as an encoded polyline.

To use another source, implement `TransitProvider` and return it from `TransitConfiguration`.

## Request and response

`POST /api/v1/transit/routes`

```json
{
  "start": { "lat": 46.757, "lng": 23.557 },
  "end": { "lat": 46.7846, "lng": 23.5862 },
  "modes": ["BUS", "TRAM", "SUBWAY", "TRAIN"]
}
```

`modes` needs at least one value. Both points must be inside the map's Romania rectangle. Trolleybuses count as `BUS`; long-distance coaches are not included.

The answer is `{ "journeys": [...], "holidayWarning": false }`; see the records in `dto` for the fields. A part with `mode: null` is walked. An empty list means nothing was found.

| Status | Meaning |
| --- | --- |
| 200 | Journeys found, or an empty list |
| 400 | Missing or invalid points or vehicles |
| 401 | Not signed in |
| 503 | Transitous failed or timed out, or the daily limit was reached |

## Settings

All are optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `TRANSIT_BASE_URL` | `https://api.transitous.org` | MOTIS-compatible server |
| `TRANSIT_USER_AGENT` | `WalkAround/1.0 (repository link)` | App name, version and contact, required by Transitous |
| `TRANSIT_TIMEOUT` | `PT8S` | Connect and read timeout, at most 12 seconds |
| `TRANSIT_CACHE_TTL` | `PT1M` | How long an identical search is reused, at most 5 minutes |
| `TRANSIT_DAILY_LIMIT` | `700` | Most searches per UTC day |
| `TRANSIT_EXTRA_HOLIDAYS` | empty | More dates that show the holiday warning, e.g. `2026-12-24,2026-12-31` |

The memory and the daily count belong to one running instance and are lost on restart.

## Transitous rules

[Transitous](https://transitous.org/api/) is run by volunteers without a guarantee. It may be used only by open-source, non-commercial projects that identify themselves with a contact, link to [its sources](https://transitous.org/sources/) and OpenStreetMap, and talk to it before sending more than about 720 searches a day. Each timetable has its own licence; for example, Cluj-Napoca's is CC BY-SA 4.0. Only run automated tests against hand-written answers, as the tests here do.

## Limits

- Timetables can be wrong on public holidays, when operators often run Sunday times. `holidayWarning` is true on legal holidays and on `TRANSIT_EXTRA_HOLIDAYS`.
- Intermediate stops, other departure times and avoiding dangerous zones are not supported.
- Danger-zone warnings for walking parts are calculated in the app.
- Nothing is stored in the database.

## Tests

From `services/routing-service`, without Docker or a network:

```sh
./mvnw test -Dtest="Transit*Test"
```
