# Event presentation components

`ReminderBanner` is mounted once in the application root. It owns the authenticated notification WebSocket and queues group-plan messages and newly arrived inbox notifications, including calendar reminders. For inbox arrivals, the socket carries only a notification ID; the banner fetches that item over authenticated HTTP, deduplicates replayed IDs, and shows its title and body for the configured display duration. Opening an inbox item marks it read and uses the notification target registry; dismissing it leaves the inbox item unread. Reconnects refresh inbox data without showing old arrivals again.

The same socket forwards `CALENDAR_CHANGED` as a refresh signal to `calendar/liveCalendar.ts`. It does not show a popup for calendar synchronization; the mounted calendar page reloads from its HTTP source of truth. Socket reconnects publish the same refresh event to recover changes made while disconnected.
