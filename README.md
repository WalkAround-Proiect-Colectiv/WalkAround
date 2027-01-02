# WalkAround

WalkAround is a cross-platform Expo app backed by two independent Spring Boot services. The implemented product flow currently covers a public Romania map prototype using hosted vector tiles, Google-based account registration, sign-in, and session restoration.

## Architecture

WalkAround follows a microservices architecture: the client communicates with independently runnable backend services, each responsible for a distinct area of functionality. The current client is built with React Native/Expo and TypeScript; backend services use Spring Boot and Java. The intended data stack is PostgreSQL/PostGIS with Flyway-managed schema changes. The current Application API uses PostgreSQL and Flyway; PostGIS is not yet represented in its migrations. Valhalla is the planned routing engine, but it is not currently integrated.

```mermaid
flowchart LR
	User --> App["Expo app<br/>iOS / Android / Web"]
	App --> Google["Google Identity"]
	App --> API["Application API<br/>Spring Boot"]
	API --> DB[("PostgreSQL")]
	API --> Piper["Piper TTS<br/>Docker"]
	API -. optional ai profile .-> Ollama["Ollama<br/>Docker"]
	App -. future realtime .-> Realtime["Realtime service<br/>Spring Boot"]
	API -. dependency present .-> Kafka
	Realtime -. dependency present .-> Kafka
```

- `frontend/` contains the Expo Router application and platform-specific session transports.
- `services/application-api/` owns registration, login, JWT validation, user lookup, and refresh-session persistence.
- `services/realtime-service/` is a separate Spring Boot service with WebSocket and Kafka dependencies. It currently has no message handlers or Kafka producers/consumers.
- `services/map-data/` owns the independent OSM import/update jobs, map PostGIS database, Flyway tile function, Martin tile/font serving, and map gateway. Its services are included in the root Compose project and do not share the Application API database.
- `services/tts/` defines the local Piper neural text-to-speech image used by the Application API for turn-by-turn audio directions.
- `docker-compose.yaml` starts the local PostgreSQL databases, Valhalla, Piper TTS, Kafka, and the map stack, plus optional `ollama` and `ollama-pull` services under the `ai` profile (with an optional NVIDIA GPU override in `docker-compose.gpu.yaml`) used by the Application API's local AI recommendation engine. The frontend and Java services are run separately.

The frontend talks directly to the Application API. PostgreSQL stores user profiles, Google identities, and refresh-session hashes. Kafka and the Realtime service are infrastructure for future functionality; they are not currently part of the registration/login request path. Public place search and reverse geocoding also go through the Application API, which currently uses Photon and the configured Romania coverage rectangle.

Route planning keeps coordinates as its canonical data. The frontend reverse-geocodes route start points, destinations, intermediate stops, and saved-route destinations through `GET /api/places/reverse` so the interface can show readable place names without changing routing or saved-route payloads. If the lookup is unavailable, the UI uses a neutral fallback label rather than exposing raw coordinates.

On the `/map` screen, a long press on native or web, or a single click on web, selects the nearby POI and places a pin. POI selection uses a 15-meter physical hit area that is converted to screen pixels by zoom and latitude and bounded to 8–24 px. If a press or click matches more than one nearby POI, the details control cycles through them with Previous/Next controls and an `n/m` counter. Coordinates can also be entered in the search field, and web double-click or native double-tap places the selected map pin at that point. The map's X control removes the selected marker. If no POI is found near the gesture, the interaction falls back to a coordinate-only selected location. Coordinate and routing state remains in `lat`/`lng` form; names are display metadata, and coordinate/routing payloads keep latitude/longitude as their source of truth rather than substituting place names.

### Map Direction

The `/map` screen supports both hosted OpenFreeMap tiles and the self-hosted stack in [services/map-data/README.md](services/map-data/README.md). Hosted tiles remain the default until the regional import is verified and `EXPO_PUBLIC_MAP_STYLE_URL` is configured. Neither basemap requires Google sign-in or the Application API. See the [frontend guide](frontend/README.md#map-prototype) for setup and controls. The map architecture is:

```mermaid
flowchart LR
	OSM["OSM Romania extract"] --> Import["osm2pgsql import/update"]
	Import --> GeoDB[("PostGIS")]
	GeoDB --> Martin["Martin vector tiles"]
	Martin --> Map["MapLibre renderer"]
	OSM --> Graph["Valhalla graph build/update"]
	Graph --> Routing["Valhalla routes"]
	Routing --> Map
	Reports["Future H3 danger reports"] --> GeoDB
```

The self-hosted basemap module includes a flex mapping, versioned tile query, matching style, local font serving, full-import commands, and regional replication-diff update jobs. Docker runtime validation and the Romania import are still required before deploying it; they were blocked by an unavailable Docker engine during implementation. The diagram's Valhalla and H3 branches remain future work. Valhalla builds its routing graph separately from OSM; PostGIS replication does not automatically update routes. Offline packs and terrain elevation are deferred to future stories.

## Product and Engineering Guardrails

- Start with map coverage for Romania to keep initial map data, storage, and memory requirements manageable.
- Design country coverage to be data-driven where practical, so adding neighboring countries is primarily a matter of supplying map/routing data rather than adding country-specific application logic. Revisit this assumption when selecting data sources and implementing routing.
- Use OpenStreetMap (OSM) as the primary source for map structure and features such as POIs, streets, and roads. Start with one regional PostGIS import via `osm2pgsql`, then apply matching regional replication diffs weekly rather than full reimports. Persist checkpoints, monitor lag, and include required OSM attribution.
- Use H3 cells to represent reported dangerous areas and their coverage instead of ad hoc circles. Select the cell resolution and aggregation rules to avoid misleading gaps or overly broad affected regions.
- Use Martin as the planned tile server to serve map tiles from the geospatial data store, and MapLibre GL in the client to render them. The tile server supplies viewport-specific data; MapLibre GL is the renderer, not the tile server. Avoid loading the entire regional map dataset into client memory.
- Valhalla is the planned routing engine. Model report severity so lower-risk areas can produce warnings while more serious areas influence route selection; validate the appropriate Valhalla costing or integration approach before defining the routing API. GraphHopper has also been suggested for its user-weighted hazard routing; revisit it only if the team decides to reconsider the current Valhalla choice.
- Discuss complex features and cross-service changes with the team before implementation.

## Local Development

Prerequisites: Node.js/npm, Java 25, and Docker Compose 2.20.3 or newer for `include`. Google OAuth credentials and application configuration are needed for end-to-end authentication.

1. Copy `.env.example` to `.env` and replace its placeholders. Create the database and Kafka env files referenced by `APPLICATION_API_DB_ENV_FILE_LOCATION` and `KAFKA_ENV_FILE_LOCATION`. Set `MAP_DATA_ENV_FILE_LOCATION` to the map env file path relative to the repository root (default: `services/map-data/.env`); run `node services/map-data/manage.mjs init` if that file does not exist.
2. If the map database has not been imported yet, run `node services/map-data/manage.mjs setup` first. Otherwise, stop the old standalone map Compose project as described in [the map guide](services/map-data/README.md#moving-from-the-standalone-map-project), then start local infrastructure with `docker compose up -d` from the repository root.
3. Configure and run the Application API as described in [services/application-api/README.md](services/application-api/README.md).
4. Configure and run the app as described in [frontend/README.md](frontend/README.md).

For local routing and audio directions, the root `.env` maps Valhalla to `8022:8002` and Piper TTS to `5000:5000`. The Application API uses these host-facing URLs by default: `VALHALLA_URL=http://localhost:8022/route` and `TTS_BASE_URL=http://localhost:5000`. Keep environment files limited to `KEY=value` entries; shell commands such as `cd frontend` do not belong in `.env` files.

For the optional local AI recommendation engine, `AI_ENABLED=false` by default, so the Application API runs without Ollama and falls back to deterministic rule-based recommendations. To enable it, start the optional `ai` profile with `docker compose --profile ai up -d` (which binds Ollama to `127.0.0.1:11434` and pulls `AI_MODEL`, default `qwen2.5:3b`) and set `AI_ENABLED=true` and `OLLAMA_BASE_URL=http://localhost:11434` in `services/application-api/.env`. On hosts with an NVIDIA GPU, enable `docker-compose.gpu.yaml` via `COMPOSE_PATH_SEPARATOR=:` and `COMPOSE_FILE=docker-compose.yaml:docker-compose.gpu.yaml` in the root `.env`; on CPU-only hosts, raise `AI_TIMEOUT` (e.g. `PT90S`) or switch `AI_MODEL` to a smaller model such as `qwen2.5:1.5b`.

The root `.env.example` contains placeholders rather than ready-to-run values. Frontend configuration is separate and uses `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.

## Container Resource Limits

The central Compose project sets per-container memory and CPU ceilings. Defaults are intended for local development with roughly 16 GiB available to Docker; they are upper bounds, not reserved capacity. Set the matching variables in the root `.env` or `services/map-data/.env` before restarting a service to tune them.

| Container | Memory | CPUs |
| --- | ---: | ---: |
| Application API database | 1 GiB | 1 |
| Routing API database | 1 GiB | 1 |
| Valhalla | 5 GiB | 4 |
| Piper TTS | 1 GiB | 2 |
| Ollama (optional, `ai` profile) | 4 GiB (8 GiB GPU override) | 4 |
| Kafka | 1.5 GiB | 2 |
| Map database | 3 GiB | 3 |
| Map import/update job | 3 GiB | 2 |
| Map schema job | 128 MiB | 0.5 |
| Map migration job | 768 MiB | 1 |
| Martin | 512 MiB | 1 |
| Map gateway | 128 MiB | 0.5 |

The map import and schema/migration jobs run only when needed. The `ollama` container (and its one-shot `ollama-pull` helper) only runs when the `ai` profile is enabled; tune its limits with `OLLAMA_MEMORY_LIMIT`, `OLLAMA_CPU_LIMIT`, and `OLLAMA_GPU_MEMORY_LIMIT` in the root `.env`. Valhalla tile building and a full map import can both use substantial memory; run them at separate times if Docker approaches its available memory. Check actual usage with `docker stats` and raise a service's limit in its `.env` if it is killed at its cap. The Spring Boot applications and frontend run outside these containers and are not covered by these limits.

## Documentation

- [Frontend](frontend/README.md)
- [Application API](services/application-api/README.md)
- [Realtime service](services/realtime-service/README.md)
- [Local AI recommendation engine](services/application-api/src/main/java/services/applicationapi/ai/README.md)
- [Upcoming events: backend](services/application-api/src/main/java/services/applicationapi/events/README.md) and [frontend](frontend/src/events/README.md)
- [POI photos: backend](services/application-api/src/main/java/services/applicationapi/poiimages/README.md) and [frontend](frontend/src/poiimages/README.md)
- [Audio directions: Piper container](services/tts/README.md) and [Application API TTS](services/application-api/src/main/java/services/applicationapi/tts/README.md)
- [Public transport routes: backend](services/routing-service/src/main/java/services/routingservice/transit/README.md) and [frontend](frontend/src/transit/README.md)
- [Map data and self-hosted tiles](services/map-data/README.md)
