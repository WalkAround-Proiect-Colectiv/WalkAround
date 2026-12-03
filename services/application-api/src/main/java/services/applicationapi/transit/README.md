# Public transport proxy (SCRUM-53)

`TransitRouteProxyController` exposes `POST /api/v1/transit/routes` to the app and forwards the request, with the user's access token, to the routing service at `ROUTING_SERVICE_URL`. Signing in is required; the global security configuration already protects the path.

The routing service validates the request and finds the journeys. The request, the response and the settings are described in the [routing service's transit README](../../../../../../../routing-service/src/main/java/services/routingservice/transit/README.md).

| Status | Meaning |
| --- | --- |
| 200 | Journeys found, or an empty list |
| 400 | Missing or invalid points or vehicles |
| 401 | Not signed in |
| 503 | The journey planner is unavailable or the daily limit was reached |
| 502 | The routing service could not be reached or failed |
