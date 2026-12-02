# Notification inbox client

`inbox.ts` calls the authenticated `/api/notifications` endpoints. The global banner uses `getNotification(id)` after an `INBOX_CHANGED` WebSocket signal to load the authoritative title, body, read state, and deep-link target for a new arrival. The inbox page uses list, unread count, read, and delete operations. Only the server determines notification content and ownership.
