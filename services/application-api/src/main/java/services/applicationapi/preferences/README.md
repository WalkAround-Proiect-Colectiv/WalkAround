# User preferences

`PreferencesController` exposes `GET /api/users/me/preferences` and `PUT /api/users/me/preferences` for the authenticated user (user ID comes from the access JWT `sub` claim). Responses use `Cache-Control: no-store`.

## Catalog structure

Preferences are stored in a data-driven database catalog seeded by Flyway (`V9__create_user_preferences.sql` and `V56__expand_user_preferences.sql`):

- `preference_categories`: 8 ordered sections (`trips`, `local_mobility`, `activities`, `events`, `food`, `safety`, `accessibility`, `weather`).
- `preference_questions`: 17 questions ordered by `(category display_order, question display_order, id)`. Each question belongs to one category and defines a `selection_mode` (`SINGLE` or `MULTIPLE`).
- `preference_options`: machine-readable option IDs formatted as `<question_id>.<option>` (lowercase `snake_case`).
- `user_preference_choices`: joins `users` and `preference_options`.

## Selection rules

- Every question is optional. An empty selection means "no preference" (for example, no dietary restrictions), except `place_rating`, which also includes an explicit `place_rating.any` ("Any rating") option.
- `SINGLE` questions allow at most one selected option; sending two or more options for a `SINGLE` question returns `400 Bad Request` without modifying existing choices.
- `PUT /api/users/me/preferences` locks the user row (`users.findForUpdate`), rejects duplicate or unknown option IDs with `400 Bad Request`, replaces all stored choices for that user in one transaction, and publishes `UserPreferencesUpdatedEvent(userId)` so downstream caches (such as the `ai/` recommendation cache) evict stale per-user entries after commit.

## Extending the catalog

Add new categories, questions, or options via a new Flyway migration. **Never delete existing option IDs**, because `user_preference_choices` has an `ON DELETE CASCADE` foreign key to `preference_options` and deleting an option would silently remove users' saved choices.
