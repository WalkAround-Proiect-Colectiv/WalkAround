# Notification inbox services

`NotificationInboxWriter` is the feature-facing interface for durable notifications. `NotificationInboxReader` owns user-facing reads and state changes. `NotificationInboxService` validates drafts, writes idempotently by recipient/source/event ID, scopes reads to the authenticated user, and returns 404 for a missing or deleted single item. The outbox relay separately sends an `INBOX_CHANGED` hint; the WebSocket signal contains no notification content. The frontend fetches content by ID for an arrival popup.
