# Upcoming event services

`EventsService` resolves and caches locality event lists. `EventDetailsEnrichmentService` adds cached provider details when an event is opened, while `EventDetailsServiceImpl` combines list, details and saved-interest data for the HTTP response. `EventListBuilder` normalizes provider dates, filters past results and deduplicates events by stable keys.

`EventInterestService` owns the authenticated user's saved events. Its mark and unmark methods also call `service/calendar/EventInterestCalendarSync` within the same transaction. The calendar integration uses the saved interest UUID as the source activity ID, so repeated marks update one calendar entry and unmarking removes it. Calendar owns all reminder preferences and delivery for these entries. See `calendar/README.md` for the event-to-calendar mapping and the parent events README for request flows and provider usage.
