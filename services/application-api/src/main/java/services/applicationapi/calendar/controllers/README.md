# Calendar HTTP API

`CalendarActivityController` exposes authenticated create, visible-range list, and reminder update operations under `/api/calendar/activities`. The JWT subject is parsed as the owner UUID. Responses are `no-store`. `CalendarActivityExceptionHandler` maps validation and parsing errors to 400, missing activities to 404, missing principals to 401, and logs unexpected errors before returning a generic 500 response.
