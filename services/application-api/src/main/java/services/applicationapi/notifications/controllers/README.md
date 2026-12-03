# Notification inbox HTTP API

`NotificationInboxController` exposes authenticated owner-scoped list, single-item lookup, unread count, read, and delete operations under `/api/notifications`. The single-item GET is used by the live arrival popup to fetch content after a WebSocket signal containing only an ID. Responses disable caching. `NotificationInboxExceptionHandler` maps invalid input, missing items, authentication failures, and unexpected errors to client-safe problem responses.
