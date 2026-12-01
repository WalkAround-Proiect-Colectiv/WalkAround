# Notification inbox

The `notifications` feature contains the authenticated API client, the inbox page, and the deep-link registry. `app/notifications.tsx` exposes the page; the map's floating menu opens it. The page reloads on focus, on an `INBOX_CHANGED` WebSocket signal, and after the notification socket reconnects. It shows unread state, pages through older rows, and opens a supported target. `liveInbox.ts` is a small in-app event bus; the existing global `ReminderBanner` owns the authenticated notification socket and publishes only the refresh signal to the inbox page. The inbox then fetches authoritative data over HTTP.

The inbox uses `FlatList` viewability tracking to mark an unread item as read after at least half its card has been visible for 750 ms while the inbox screen is focused and the app is active. Loading a page does not mark off-screen items. Read requests for the same item are shared while in flight, and the local read state changes only after the API confirms the update. Tapping an item also uses the same read request before opening its target.

`useMapInboxNotice.ts` reads `/api/notifications/unread-count` when the map gains focus and when the global notification socket reports an inbox change. The map menu shows the count beside Inbox, including zero (capped visually at `99+`). On each map visit, a positive first count shows a small, dismissible reminder with an Inbox link. The reminder uses the existing configured notification display duration and does not appear for signed-out users, zero unread items, or a failed count request. Returning from the inbox fetches a fresh count, so reading or deleting notifications is reflected in the menu.

Each card has a separate Delete action with an inline confirmation. After `DELETE /api/notifications/{id}` succeeds, the card disappears from the local list. The server hides deleted rows from later page loads and unread counts. Delete and Open are separate controls, so deleting an item does not follow its deep link.

Targets are data from the server, never executable URLs. `navigation.ts` accepts only known route keys and validates parameters before calling Expo Router. Add a registry branch when a new feature wants its inbox notifications to open a resource. If a target key is unknown, the page shows a helpful message and does not navigate. The backend writer and storage do not need to change.

The `calendar_activity` target validates a manual activity UUID and ISO start instant, then opens the calendar on that day with the matching activity details. The calendar loads the user's activities before showing the details, so the target cannot expose another user's activity.

The app's temporary WebSocket `ReminderBanner` remains separate. An inbox item appears only after a feature deliberately writes it through the backend `NotificationInboxWriter`; live delivery does not automatically persist anything.
