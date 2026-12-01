# Calendar activity service

`CalendarActivityService` is the use-case interface; `CalendarActivityServiceImpl` validates and stores user-owned manual activities. Creation trims text, checks limits and control characters, requires the end after the start, and stores the notification preferences without scheduling delivery. Lists reject invalid or overlong ranges. Reminder updates require ownership and return 404 for another user's or missing activity. Mutations are transactional and log stable IDs for debugging.
