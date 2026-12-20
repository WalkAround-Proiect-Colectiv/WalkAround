# Private Journal Trips

## Visited cities map

The journal map opens on **Visited**. **Wish list** is a separate view of the same Europe atlas. Search a city, choose a suggestion, and its target destination is saved as a purple pin with the journal map's default ✦ symbol. The selected pin grows and receives a gold border until its card is closed or another pin is selected. Tapping a reference city dot fills the Wish list search with that city name. Romanian reference cities appear in Wish list view, and Romanian cities can also be found through search. Tapping a saved pin shows its name and an explicitly confirmed removal action. Wish list cities are private to the signed-in user and survive app restarts through `/api/journal/wish-list/cities`. The two views keep separate pins; switching views does not alter trips or the main application map. The empty Wish list leaves the map unobstructed, and search results show city and country without an added action label.

The journal list links to `/journal/map`, a separate interactive Europe atlas. Its back button returns to `/journal`. It shows country boundaries, country and city names, and a distinct country color based on the number of unique visited city names recorded there. Every saved trip contributes its destination city, even before a journal day is added. Journal days with a selected place and coordinates also contribute pins. Pins use the related trip or day's cover thumbnail when available; selecting one opens its journal trip. The signed-in owner's records come from `GET /api/journal/trips/visited-cities`. The frontend resolves destination coordinates with the existing city search API, matching both city name and country code. The country outlines use bundled Natural Earth 1:50m data; city and country labels use OpenFreeMap vector tiles.

The atlas includes reference city dots. Selecting a journal pin opens a small city card that links to the trip and has an X button to close it.

The reference dots and zoom-dependent city labels come from one city dataset, including Romanian cities, and appear in both views. Country names come from OpenFreeMap place tiles. A Romanian journal city can also have its own visited pin.

Country colors use a nine-step scale: 1–3 distinct visited cities are three greens, 4–6 are three blues, and 7–9 or more are three purples. Countries with no visited cities keep the neutral atlas color.

## Daily journal

Each day can have up to eight optional tags. `JournalDayTags` offers food, people, adventure, culture, nature, history, art, and relaxation as quick choices and accepts custom tags. The same selected tags appear on the timeline card and in the full day story. Create and edit send the tag array with the day request; removing every tag sends an empty array.

Story media is added from the shared rich-text editor's Write tab. Images (JPEG/PNG, up to 5 MB), MP4 videos (up to 20 MB), and voice recordings (M4A/WebM, up to 2 MB and 60 seconds) are staged locally during creation/editing. Insert uses the text cursor position; the Story layout and Preview render media between the surrounding text passages. Voice recordings start from **Record voice**, then **Use recording** inserts the clip at the cursor captured when recording started; **Discard** cancels it. A saved media card can be moved to the current cursor or removed. Text edits adjust media positions. Saving the day first gives media an owned day ID; each file then uploads with a stable client-generated UUID. A failed upload leaves the saved day intact, and Retry reuses the same UUID. Voice playback refreshes the private signed URL through the owner-scoped media endpoint. The media controls use the same editor in create and edit flows.

If the user continues after a failed upload, the form removes references to pending files from the saved document before leaving. Media deletion also removes its block server-side, including when a client calls the delete endpoint directly. Older attachments without a block are displayed after the text until the entry is edited and saved.

Daily descriptions use the shared `RichStoryEditor` on creation and editing. Its mobile Write and Preview tabs let the user select text and apply bold, italic, underline, editorial/sans/typewriter fonts, five sizes, five text colors, and highlights. With no selection, a toolbar choice sets the style for subsequently typed text until toggled off. Write mode shows the current typing style and formatting marks; Preview and the timeline render styled text and media blocks in document order. The API carries `WA_RICH_TEXT_V2:` followed by a version 2 document of ordered text and media blocks. Each text block has its own UTF-16 formatting ranges, and each media block references a day media ID. The backend persists this as `jsonb`; older plain and version 1 descriptions remain readable. The editor limits visible text to 4,000 characters and at most 200 formatted runs. No HTML is accepted or rendered.

The Paragraph toolbar applies Plain, Heading 1–3, bulleted list, or numbered list formatting to the current line or every selected line. These styles are stored as a validated `block` mark in the existing text runs, so no database migration or new document version is needed. Write mode shows the applied marks; Preview, story cards, and excerpts render heading sizes and list markers. Ordered list numbers are derived from consecutive numbered lines. Existing documents without block marks keep their original appearance.

The Write tab uses one horizontally scrollable, touch-sized toolbar instead of separate rows for every option. It keeps paragraph style, bold/italic/underline, font/size, color/highlight, and Insert media together. Tapping a category opens its controls directly below the toolbar; only one category is open at a time. Formatting marks appear below the input when styled text exists, while Preview remains a separate tab.

A selected text range is retained while the user opens a toolbar panel and chooses formatting. Inline choices apply to every selected character; paragraph choices apply to every line touched by the selection. The range is released when the user returns to the text input or changes the story text, so subsequent typing uses the active typing style.

The trip detail screen now leads with a light, photo-led chronological timeline inspired by `frontend/design-ides/daily_trip_journal.jpeg`. A vertical rail marks the day number from the trip start; each day card shows its cover, date, place, time, title and story preview. Selecting a card opens the full story in a modal. The empty state offers the first-day action. The trip cover and edit/delete controls remain available.

`JournalDayForm` creates one day at a time. Only the title must be entered; description, location, and cover photo are optional. Date and time are prefilled, and the backend defaults them to noon on the trip's first day if omitted by an API caller. The date picker is limited to the trip dates and the shared clock picker selects time without keyboard entry. Place search calls the journal's country-scoped location endpoint; the backend uses Photon and falls back to Nominatim when Photon fails. A user must choose a suggestion before a place is attached. Nominatim may return no match for a partial name, so the form asks for a full place name. The map's Romania-only search remains unchanged.

Creation uses a stable request UUID for retries. Photo upload is a second step after the day is saved. The form shows “Continue without cover” only after an upload failure or when a saved day has no cover; it stays hidden during a normal upload. Retrying the upload never creates another day. The day and cover are owner-only. No activity, gallery, or video editing is included yet; the timeline displays only saved days.

Tapping a timeline card opens its story; **Edit day** opens the same form prefilled with its current details. Users can change title, description, date/time, place, and cover, or clear the optional place and cover. `PUT /api/journal/trips/{tripId}/days/{dayId}` saves the text/date/place first; cover replacement or removal uses its separate media endpoint. If a cover change fails after the day update, the saved details remain and the form offers a media retry or return to the timeline with the current cover. The timeline reorders days by the updated local time.

**Delete** in the day story opens an inline confirmation. Only confirmation sends `DELETE /api/journal/trips/{tripId}/days/{dayId}`. The modal stays open with a retryable error if deletion fails; success removes the day from the timeline immediately. The backend also removes its private cover file.

The layout uses rounded surface cards, a readable light palette, 48-pixel actions, and the shared modal date/time pickers in line with [Material Design 3 date](https://m3.material.io/components/date-pickers) and [time picker](https://m3.material.io/components/time-pickers/) guidance.

Open **Private journal** from the map's features menu. `/journal` lists only the signed-in user's trips and supports debounced search by trip title or destination city (backed by PostgreSQL `pg_trgm` similarity and substring matching); `/journal/new` supports manual creation and importing a personal saved plan; `/journal/[id]` shows a trip with Edit and confirmed Delete actions. Signed-out users are redirected to login. Each trip supports an optional cover image shown on the trip list and detail screens. Expenses, bookings, multi-photo galleries, and attraction collections are not implemented by this feature.

## Trip notes

`JournalNotesSection` adds a phone-style notes section on `/journal/[id]` below the daily timeline, backed by `GET`, `POST`, `PUT`, and `DELETE /api/journal/trips/{tripId}/notes`. Users can create notes, filter them by title or content once two or more notes exist, edit them in a modal sheet, and delete them with explicit confirmation.

Either a title (up to 120 characters) or note body (up to 10,000 characters) is required; untitled notes derive their list heading from the first non-empty line. Creation sends a stable client UUID (`Crypto.randomUUID()`) for idempotent retries, while updates send the note ID as `requestId`.

## Creation And Import

Name, description, a selected destination, and start/end dates are mandatory. Names allow 120 characters and descriptions 2000, matching the planner's field sizes. Destination search uses the planner's `searchCities` client and its existing GeoNames/country-catalog validation. There is no separate geographic provider or additional API key. The allowed countries are the planner's currently imported EU-only catalog, not all geographic Europe.

Manual creation requires choosing both dates; the end can equal the start. Past dates are supported for recording trips after travel. The end date must be the same as or later than the start date. The journal settings endpoint supplies today's UTC calendar date for the initial calendar view; journal date selection can navigate into the past without changing CalendarPicker's defaults in other planner flows.

Import lists all personal saved plans with pagination, including expired windows and empty descriptions. Group plans are excluded. Selecting a plan prefills its name, description, and destination, all of which remain editable. Missing descriptions must be entered. The user explicitly chooses:

- **Saved departure dates**: start must fall within the saved departure window, including past dates.
- **Custom date**: any valid date, including dates before today and dates outside an expired source window.
- **Yes, keep N nights**: the UI previews start plus N calendar days; the API computes the authoritative end date.
- **No, choose an end date**: an explicit end is required; same-day trips are allowed.

Imports are independent snapshots. Editing a journal trip does not modify the source plan and uses normal journal date fields rather than repeating import choices. A plan may be imported repeatedly for different trips. Deleting a source plan does not delete journal trips. Existing journal records remain readable after their dates pass.

## Cover Image

- Users can choose an optional JPEG or PNG cover image (up to 5 MB) during manual creation, saved-plan import, trip editing, or directly from `/journal/[id]`.
- Images are picked with `expo-image-picker` and uploaded via `POST /api/journal/trips/{id}/cover-image`; existing covers can be replaced or removed (`DELETE /api/journal/trips/{id}/cover-image`).
- Cover thumbnails and full images are rendered only from validated `https://` signed ImageKit URLs returned by the API.

## Reliability And Privacy

The existing authenticated request helper handles all API calls. The backend derives the owner from the access JWT. Client fields contain no owner or group ID. Loading, empty, retry, and error states are provided, and user changes/unmounting prevent old requests from navigating into a different user's journal.

A create attempt gets a client UUID. Retrying an unchanged failed submission reuses that ID; editing the payload creates a new attempt. The API serializes creation per owner and compares a stored request fingerprint to prevent duplicate creation on retries. Intentional repeat imports use fresh IDs. Form values remain present after failed saves. Deletion requires explicit confirmation.

## Checks

From `frontend/`: `npm run lint`, `npm run typecheck`, `npm test`. Focused date/API tests: `node --test tests/journal.test.mjs`. Browser checks cover manual and imported creation, mandatory descriptions, past/window date selection, saved-night confirmation, editable fields, retry IDs, owner edit/delete UI, and desktop/mobile overflow. Database and ownership integration tests live under the Application API's `journal` tests and require Docker.
