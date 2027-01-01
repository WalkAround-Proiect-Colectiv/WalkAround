# Upcoming events (SCRUM-35)

A dedicated section listing upcoming events in the town the user is in. Marked events appear in Calendar, where users can enable in-app or email reminders. Signed-out visitors are redirected to `/login`. The backend is described in the [events backend README](../../../services/application-api/src/main/java/services/applicationapi/events/README.md).

## Routes

| Route | File | Purpose |
| --- | --- | --- |
| `/events` | `pages/EventsScreen.tsx` | **Nearby** and **Interested** tabs. Opened from **Upcoming events** in the map's features menu. |
| `/events/details?localityKey=…&eventKey=…` | `pages/EventDetailsScreen.tsx` | One event: date, venue, address, description, ticket links, the interested toggle. Map features can open events here with the same two keys. |

## Position

The list asks for foreground location permission and uses the device position. If permission is denied or location is unavailable, it uses the map centre passed by the menu as `lat`/`lng` route parameters and says so under the town name. Without either, it asks the user to allow location. The backend rounds the position to about 1 km before resolving the town.

## Behaviour

- The nearby list loads once when the screen opens; **Try again** reloads after an error. The first request for a town can take several seconds because the backend may search the provider; later requests come from its cache.
- The list shows whatever the backend returns for the town. An empty result shows "No upcoming events near you". A `stale` response shows a note that an older saved list is displayed.
- The heart on a card marks or unmarks an event. The **Interested** tab reloads when the screen regains focus, so changes made on the details screen appear. Marked events sync to Calendar; reminder preferences are set there.
- The reminder settings link opens the exact calendar activity and its settings modal through the calendar's `activityId` and `startsAt` route parameters. For an older saved event without a calendar entry, the link synchronizes it first.
- Ticket and image links are used only when they are `https://` URLs (`isSafeLink` in `format.ts`).
- The data attribution from the backend is shown under the list.

## Shared notification banner

`components/ReminderBanner.tsx` is mounted in the root layout. Calendar in-app reminders arrive through the durable notifications inbox and appear in the shared arrival popup.

The same banner shows new notification inbox arrivals. An `INBOX_CHANGED` signal contains only the item ID; the client fetches the owner-scoped notification over HTTP before showing its title and body. Tapping the popup marks it read and opens its registered destination, while dismissal leaves it unread. The inbox refresh signal is still published for the inbox page and map count.

The same banner and authenticated WebSocket also handle `GROUP_PLAN_SAVED` messages. A connected group member sees the group name and new plan title; **View plan** opens that group's saved preset. These live group notifications are deduplicated by plan ID. They are not stored as unseen notifications, so a disconnected member can find the plan in the group view but will not see a missed banner on sign-in.

For an already open group page, the banner also publishes the plan's group and plan IDs through the trip-planning feature's in-memory subscription channel. That page reloads its saved-plan list immediately. The banner remains the only WebSocket connection for these notifications.

Each banner automatically disappears after `EXPO_PUBLIC_NOTIFICATION_DISPLAY_SECONDS` (default 8, accepted range 1–60). The timer starts when that notification reaches the front of the queue, so queued messages each get their own display time. Automatic dismissal is visual only: inbox items remain unread until opened. Group plan notifications are transient and have no seen state.

- It connects to `${EXPO_PUBLIC_WS_URL}/ws/notifications?token=<access token>`. Browsers cannot send headers with WebSockets, so the token goes in the query string. The connection is reopened when the session token is refreshed or the connection drops; an expiring session is refreshed before connecting.
- Inbox notifications missed while offline remain available in the inbox and are loaded there after reconnect.

There are no operating-system push notifications. Calendar reminders can be delivered in-app and by email.

## Files

- `api/events.ts`: request types and calls (`getNearbyEvents`, `getEventDetails`, `getInterests`, `markInterest`, `unmarkInterest`, `getEventRecommendations`, `RecommendedEvent`, `EventRecommendationsResponse`). Uses a 60-second default timeout (and 120 seconds for `getEventRecommendations` to accommodate cold town fetches plus local AI inference). `getEventRecommendations` also accepts an optional `signal` (`AbortSignal`) to cancel superseded in-flight requests cleanly, distinguishing caller aborts from timeouts.
- `format.ts`: date formatting and the https link check.
- `components/EventCard.tsx`: a list card with an optional `reason?: string` line for recommended events. The open area and the heart are sibling buttons, since a button inside a button is invalid on web.

## Tests

`tests/events.test.mjs` covers date formatting and link checks. Run `npm test`.
