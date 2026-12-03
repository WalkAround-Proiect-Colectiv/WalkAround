# Public transport (SCRUM-53)

Adds **Walk / Public transport** to the route planner on the map.

## Using it

1. Sign in, open the route planner and choose a start and a destination.
2. Press **Public transport** and choose vehicles: Bus, Tram, Metro, Train. All are chosen at first.
3. Press **Find routes**. A search runs only when the button is pressed.
4. Choose one of at most three journeys. Its steps are listed and it is drawn on the map, walking in grey and each ride in its line's color.

Changing the start, the destination or the vehicles hides the results until the next search.

## Files

| File | Purpose |
| --- | --- |
| `types.ts` | The API's response types |
| `api.ts` | Calls `POST /api/v1/transit/routes` with the session token |
| `journeys.ts` | Path decoding, map lines, texts, danger-zone check; no React, covered by `tests/transit.test.mjs` |
| `useTransitRoutes.ts` | State of the chosen vehicles and the current search |
| `components/TravelModeSwitch.tsx` | The Walk / Public transport switch |
| `components/TransitPanel.tsx` | Vehicles, button, warnings, journeys and credits |

`map/MapScreen.tsx` holds the chosen travel mode, shows these components and passes the journey's lines to the map. Both map canvases use a line's `color` property when it has one. With Public transport chosen, walking routes are not calculated.

## Behaviour

- Journeys leave now. Times are always shown in Romanian time.
- A warning is shown on public holidays, and when a walking part crosses a reported danger zone (any reported zone, whatever its active hours). Routes do not avoid the zones.
- Stops, **Avoid dangerous zones** and **Start** (live navigation and voice) are only for walking. Saved routes do not remember the travel mode.
- The links to Transitous' sources, OpenStreetMap and the operators must stay visible; Transitous requires its attribution.

Backend: [routing service](../../../services/routing-service/src/main/java/services/routingservice/transit/README.md) and [API proxy](../../../services/application-api/src/main/java/services/applicationapi/transit/README.md).

## Try it

Start the Application API, the routing service and the web app (Valhalla is not needed), sign in, and plan Cluj-Napoca `46.7570, 23.5570` to `46.7846, 23.5862`. With only **Tram** chosen you should get trams; with only **Metro**, "No public transport was found". Nothing is found at night when the vehicles do not run.

Automated tests: `npm test`.
