# User preferences

`PreferencesScreen` (`pages/PreferencesScreen.tsx`) serves the authenticated `/preferences` route, opened from `/account`. It fetches and saves the user's selections via `api/preferences.ts` (`GET` / `PUT /api/users/me/preferences`).

Option IDs, categories, and `selectionMode` (`SINGLE` / `MULTIPLE`) come from the backend catalog; see [the backend preferences guide](../../../services/application-api/src/main/java/services/applicationapi/preferences/README.md). `normalizePreferences` in `selection.ts` supplies safe defaults (`categories: []`, `selectionMode: 'MULTIPLE'`, `description: null`) so older responses still render cleanly.

## Display styles

`displayStyle` in `selection.ts` maps each question to one of three UI styles:

- `cards-multiple` (`PreferenceOptionCard` with `variant="checkbox"`): multi-select cards with `Select all that apply · N selected`.
- `cards-single` (`PreferenceOptionCard` with `variant="radio"`): single-select cards with `Choose one`. Selecting a card replaces any previous choice in that question, and tapping the selected card again clears it back to no preference.
- `toggles` (`PreferenceToggleRow`): full-row `Switch` controls (`N enabled`) for questions listed in `TOGGLE_QUESTION_IDS` (`safety_routes`, `accessibility`).

Each option card and toggle row renders a monochrome `lucide-react-native` icon mapped by option ID in `components/preferenceOptionIcons.ts` (using muted gray when unselected and the primary blue when selected). Unknown future option IDs safely render without an icon.

## Sections and saving

- `groupByCategory` groups questions in backend category order, drops empty categories, and routes any unknown `categoryId` to a trailing `Other` section.
- `PreferenceCategoryChipBar` stays pinned below the header when there are multiple categories, letting users jump directly to any section (expanding it if collapsed) with per-category selected counts.
- `PreferenceCategorySection` renders each category as a collapsible card with a `N selected` badge and a per-section **Clear section** action. The first category starts expanded while the rest start collapsed; an **Expand all / Collapse all** control toggles every section.
- **Clear selections** clears all choices across categories.
- The footer shows `N unsaved change(s)` when `isDirty` is true, **Cancel** to restore the last saved choices, **Save preferences** (guarded by a `saving` ref against double submits), and a confirmation modal when leaving with unsaved edits.

## Tests

Pure selection, grouping, normalization, and dirty-state helpers are covered by `tests/preferences.test.mjs`. Run `npm test` from `frontend/`.
