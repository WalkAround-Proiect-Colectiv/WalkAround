# Places to visit in journal trips (frontend)

The **Places to visit** section on a journal trip page (`/journal/[id]`). The API is described in the [backend README](../../../services/application-api/src/main/java/services/applicationapi/journalplaces/README.md).

## What the user can do

- **Add place** opens a search field. Results appear 400 ms after typing stops, from two characters. Tapping a result saves it; saved results show a check mark.
- **View on map** opens the map at the place, with its own panel: details, photos, comments, share and route.
- **Remove** asks for confirmation first.

For trips outside Romania the section explains that places cannot be added, because the map covers only Romania. Places saved earlier stay visible.

## Files

| File | Purpose |
| --- | --- |
| `JournalPlacesSection.tsx` | The section and its search |
| `api.ts` | Endpoints and error messages |
| `client.ts` | The API with the signed-in session |
| `places.ts` | Type labels and the data handed to the map |

## Connection with other features

- `journal/JournalPages.tsx` shows the section between the daily timeline and the notes. The section loads its own data.
- `map/MapScreen.tsx` exports `mapRedirectState`, also used by shared locations in group chat. Its optional `poiId` makes the map open the panel of that exact place instead of searching by name. Chat locations do not set it and work as before.

## Tests

From `frontend`: `npm test` (`tests/journalPlaces.test.mjs`), `npm run typecheck`, `npm run lint`.
