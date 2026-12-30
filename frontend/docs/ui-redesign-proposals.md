# WalkAround UI/UX redesign proposals

Three clickable directions for one five-compartment app. This is a spec plus throwaway demos: **no production code was changed.**

| | |
| --- | --- |
| Status | Proposal for a team vote |
| Demos | [Switcher](./ui-demos/index.html) · [1 Sandbar](./ui-demos/demo-1.html) · [2 Postcard](./ui-demos/demo-2.html) · [3 Dusk](./ui-demos/demo-3.html) |
| Inputs | [UI-UX-REDESIGN-PROMPT.md](../UI-UX-REDESIGN-PROMPT.md) Parts 1–4, [Traver screenshots](./ui-reference/), FindPenguins, Figma: TravelSafe, Alpine, Travelog, World Tours |
| Covers | Deliverables 1–9 of the prompt, in order (sections 1–9), plus a team vote sheet (Appendix) |

---

## 0. Inputs, assumptions and the three directions

### What the references contributed

| Reference | Used for |
| --- | --- |
| FindPenguins | Vibrant map and route against calm surfaces; phone-with-route storytelling; animated start-to-end path. Not used: social feed. |
| Travelog (Figma) | Full-bleed scenic hero, translucent top bar with search pill and account, bold left headline, pill CTA, three frosted highlight cards. Adapted to WalkAround's pillars; a dark scrim sits behind white text for contrast. |
| Alpine (Figma) | Frosted filter bar and outline search pill over an atmospheric landscape. |
| World Tours (Figma) | Story and CTA left, tall rounded destination cards right with circular prev/next arrows; hero scene follows the selected card. |
| TravelSafe (Figma) | Greeting + avatar + bell row, pill search with filter button, circular quick chips, photo cards with translucent captions, chat list with unread dots, grouped settings. Cool blue palette replaced with warm beach pastels. |
| Traver (PNGs) | Warm light canvas, rounded photo cards with heart, 2×2 illustrated interest tiles, range calendar, token sheet discipline. Pure yellow softened into pastels. |

### Assumptions (marked ASSUMPTION where they matter)

| # | ASSUMPTION |
| --- | --- |
| A1 | The [WalkAround Figma file](https://www.figma.com/design/2ioH2AXPaJgpHuhT7ArsQZ/Walkaround?node-id=13-151&t=oYchqovdhky94ITE-1) could not be opened (private to another account). The real logo and palette were not inspected. Demos use a placeholder traveler mark and keep brand blue `#0065EB` in Direction 1. Directions 2 and 3 test how far the brand colour can flex. |
| A2 | The menu item "Explore map" is the default state of the map, so it merges into Map home. |
| A3 | Journal v1 is trip-level only, matching the `journal_trips` migration: title, description, destination, dates, optional saved-plan link. The day-by-day timeline and photos in the demos are **proposed** and need backend work. |
| A4 | The notification inbox needs somewhere to persist items. Today group-plan notifications are live-only (no missed-notification inbox). v1 can be local-first. |
| A5 | Landing shows on every signed-out arrival. Whether native shows it once or every launch is an open question (section 9). |
| A6 | Voice-direction mode stays a navigation-time control. A saved default in Account is a small new local setting. |
| A7 | Demos use illustrative sample data and fictional business names. The landing pages use licensed destination photographs (Wikimedia Commons; credits are shown on every landing). The map imagery is a **baked stand-in** built from public-domain NASA Blue Marble, open elevation tiles and Natural Earth; production needs a licensed satellite source (section 6.8). |
| A8 | WalkAround is **not Romania-only**. Romania is the first country pack, and the demos use its data (places, events, danger zones, a sample trip) purely as content. Nothing in the visual system, the map style or the navigation is tied to it (section 6.8, "Country packs"). |

### The three directions at a glance

| | **1 · Sandbar** | **2 · Postcard** | **3 · Dusk** |
| --- | --- | --- | --- |
| Idea | Dock & segments | Compass & shelves | Command bar & bento |
| Mood | Morning at the shore: bright, familiar, quick | Golden afternoon postcards: warm, editorial, delightful | Sunset flyover: bold, immersive, power-user |
| Mobile nav | Floating five-item dock | Floating compass pill opens a full-screen Hub of five postcard tiles | Title pill with a switcher sheet showing live badges, plus a bottom action bar |
| Desktop nav | Left rail with labels | Top bar with five stamp tabs; logo opens the Hub | Top bar with segmented compartments and Ctrl+K command search |
| Side features | Segmented pills at the top of each room | Stacked shelves on one scrolling page | Bento tiles that expand, and master-detail panes |
| Safety access | Quiet shield button on every screen, opens a quick sheet | Quick-actions tray above the compass | Slim edge handle on the map, tile on the Explore dashboard |
| Landing | Travelog-style hero over destination photography; glass cards switch the photo | World Tours carousel of destination cards drives the hero photo | Alpine hero, then a FindPenguins scroll-story with a sticky phone showing the route |
| Map look | One Google Earth style satellite map for all three, same style everywhere; **natural** grade, bottom route sheet | Same map, **golden** grade, itinerary timeline, photo-bubble stops | Same map, **dusk** grade, route console with an optional flyover tilt |
| Type | Gabarito + Figtree | Young Serif + Hanken Grotesk | Bricolage Grotesque + Onest |
| Palette | Sand, sea-glass, ocean blue | Colour-coded pastel fields, deep teal | Blush, lilac, indigo |
| Best at | Fastest to reach anything; lowest build risk | Strongest sense of place; best Journal | Most exciting map; best on desktop |
| Trade-off | Most conventional | One extra tap to reach a room; the Hub must open instantly | Densest; most new components; the 3D flyover only works on web for now |

---

## 1. Design concept

**One home, four rooms, one lifeline.**

WalkAround is a pocket atlas for a relaxed traveler. The **map is home**: the only place with strong colour, alive with the route you are about to walk. Everything else is a **calm, warm, full-screen room** with exactly one job: Explore, Trips, Journal, Account. Side features nest inside the room they belong to instead of queuing in one long menu. **Safety is the lifeline**: not a room you visit, but a quiet control that is always one tap away and never shouts until you need it.

Personality: a relaxed traveler, not a mascot. Friendly plain copy, real destination photography on the landing, clean illustration in empty states, and no cartoon clutter.

Principles every direction follows:

1. **Colour earns its place.** Vivid colour belongs to the map, the route and navigation. Warm pastels carry every other surface. Red appears only for danger.
2. **One job per room.** Nine peer menu items become five compartments; secondary features nest inside.
3. **Always know where you are.** The active compartment is marked, sub-screens show a back arrow and a title, and back always returns to the room home, then the map.
4. **Quiet safety, fast when needed.** Two taps to the report form from anywhere, no red blob on the map, and 112 one tap from the safety sheet.
5. **Thumb first, desktop ready.** Primary actions sit in the lower part of a phone screen. Desktop gets side-by-side panes, not a stretched phone.

---

## 2. Information architecture

Every current feature stays reachable. Tags: **KEPT**, **MOVED**, **MERGED**, **NEW**.

```text
WalkAround
├─ Intro (signed-out arrival only)                       NEW  scenic landing over destination photography, CTA → Map or Sign in
├─ 1  MAP & ROUTING  (home base)                         /map
│   ├─ Explore the map: pan/zoom, locate, search (place or "lat, lng"), tap/long-press POI + pin,
│   │   nearby-POI pager, coordinate/zoom badge                                         KEPT
│   ├─ Layers & filters: POI types, event types, Safety layer, Police                   MOVED (was menu)
│   ├─ POI details: name, category, sources, photos, comments                           KEPT
│   ├─ Route: start / stops / destination, avoid danger zones, turn-by-turn,
│   │   voice mode (all / danger alerts only / off)                                     KEPT
│   ├─ Route preview animation (start → end)                                            NEW
│   └─ My routes (saved routes, signed-in)                                              MOVED (was menu)
├─ 2  EXPLORE · LOCAL PULSE & SAFETY                     /explore (new hub); /events and /recommendations stay as deep links
│   ├─ Events: Nearby / Interested, details, tickets, heart, reminders (1 h / 1 d / 1 w) KEPT
│   ├─ Weather activities                                                               MOVED
│   └─ Safety: report a danger (5 categories), Safety layer → "Show on map",
│       nearby police (1/3/5/10 km), emergency numbers                                  MOVED / MERGED
├─ 3  TRIPS & GROUPS                                     /trip-plan, /trip-groups, /trip-group-*
│   ├─ Plan a trip: plane/bus/train, budget, dates, nights, adults; tickets, stays, weather
│   │   (forecast + historical), safety check, hotlines, news, places, save preset      KEPT
│   ├─ Groups: list, create/edit, invite link, current plan, plan-saved live notice     KEPT
│   └─ Group chat: text, images, polls, replies, live updates (own fast entry)          KEPT, PROMOTED
├─ 4  JOURNAL                                            /journal                       NEW
│   └─ Journal trips: title, description, destination, dates, linked saved plan → detail
└─ 5  ACCOUNT & PREFERENCES                              /account, /preferences, /login, /register
    ├─ Profile (photo, details), Interests, Notifications, voice default (A6), sign out KEPT
    └─ Notification inbox (bell) + transient banners                                    NEW + KEPT
```

### Where each current feature moves

| Today | New home | Change |
| --- | --- | --- |
| Hamburger menu (9 items) | Compartment navigation (dock / hub / top bar) | Menu removed; every item stays reachable |
| Map filters | Map ▸ Layers & filters | MOVED |
| Explore map | Map home itself | MERGED (A2) |
| Nearby police stations | Explore ▸ Safety ▸ Nearby police, and the Safety quick sheet | MOVED |
| Plan a trip (menu + map shortcut) | Trips ▸ Plan; the route sheet keeps one "Plan a trip" link | MOVED |
| Weather activities | Explore ▸ Weather | MOVED |
| Route Search | Map ▸ Route sheet | KEPT |
| My Routes | Map ▸ Route sheet ▸ My routes | MOVED |
| Upcoming events | Explore ▸ Events | MOVED |
| Account / Sign in | Account (tab, tile or avatar) | KEPT |
| Floating red report button | Safety quick sheet and Explore ▸ Safety | MOVED, quieter |
| Danger heatmap | Map ▸ Safety layer chip | KEPT |
| Zoom, reset north, locate | Compact map controls | KEPT |
| Coordinate/zoom badge | Small badge (desktop); inside Layers popover (mobile) | KEPT, quieter |
| Notification banner | Banner stays; bell inbox added | KEPT + NEW |
| POI photos and comments | POI card and sheet | KEPT |
| Country hotlines (trip planning) | Safety ▸ Emergency numbers; still shown in the trip briefing | MERGED |
| Trip groups, invite, chat | Trips ▸ Groups; chat gets its own fast entry | KEPT, PROMOTED |
| Preferences | Account ▸ Interests | KEPT |
| Private trip journal | Journal compartment | NEW |

---

## 3. Navigation model

### 3.1 Shared rules

- The five compartments are Map, Explore, Trips, Journal, Account. The map is the entry point and the home base.
- Non-map compartments are **full-screen pages with no map behind them.** Only the Map compartment shows the map.
- The active compartment is always marked. Inside a room, sub-screens show a back arrow and a title. Browser/hardware back returns to the room home, then to the Map.
- Signed-out users can use the map. Sign-in-only features show a partial experience first, then a sign-in sheet that resumes the action (flow e).
- Desktop re-composes, it does not stretch: two or three columns, side panels instead of bottom sheets, chat beside the list.

### 3.2 Per-direction model

| | **1 · Sandbar** | **2 · Postcard** | **3 · Dusk** |
| --- | --- | --- | --- |
| Mobile primary | Floating dock: Map · Explore · Trips · Journal · You. Active item expands into a labelled pill. | Compass pill bottom-centre. Tap opens the Hub (five postcard tiles with live chips such as "3 new"). | Title pill at top ("Map ⌄") opens a switcher sheet with live rows. Bottom bar holds the page's own actions. |
| Desktop primary | 96 px left rail, icon + label, active pill | Top bar: logo (opens Hub), five stamp tabs, search, bell, avatar | Top bar: segmented compartments, Ctrl+K command search, bell, avatar |
| Side features | Segmented pills under the page title | Stacked shelves; desktop adds a sticky "on this page" index | Bento tiles expand to full panes; desktop uses list + detail |
| Back | Arrow in the page header; dock stays | Arrow in the header; compass returns to the Hub | Arrow in the header; title pill returns to the switcher |
| Compartment identity | Active dock pill | Each room has its own pastel field colour | Title pill carries room icon and badge |

### 3.3 Where global actions live

| Action | Sandbar | Postcard | Dusk |
| --- | --- | --- | --- |
| Search | Pill on the map; page search inside Events and Places | Pill on the map; search in the desktop top bar | Pill on the map; Ctrl+K command search on desktop |
| Report a danger | Shield button → quick sheet → Report | Compass tray → Report | Edge handle → quick sheet → Report |
| Safety layer on the map | Chip in the Layers row | Layers popover | Layers chip + edge handle |
| Notifications | Bell in the page header | Bell in the header or Hub | Bell in the top bar |
| Account | Fifth dock item | Hub tile and avatar (desktop) | Avatar menu and switcher row |

### 3.4 Cost to reach, from the map (taps on phone / clicks on desktop, as built in the demos)

| Goal | Sandbar | Postcard | Dusk |
| --- | --- | --- | --- |
| Open the group chat | 2 / 2 | 2 / 2 | 2 / 1 |
| Open the report form | 2 / 2 | 2 / 2 | 2 / 2 |
| Nearby police | 2 / 2 | 2 / 2 | 2 / 2 |
| A weather activity | 2 / 2 | 2 / 2 | 2 / 1 |
| Start a new trip plan | 2 / 2 | 3 / 3 | 3 / 2 |
| Open the journal | 1 / 1 | 2 / 1 | 2 / 1 |
| Edit interests | 2 / 2 | 2 / 2 | 3 / 2 |

---

## 4. Key screens

Layouts are written top to bottom for a 390 px phone. Desktop (1440 px) notes follow each table. Direction-specific composition is called out where it differs.

### 4.1 Map & Routing (home base)

```text
┌────────────────────────────┐
│ 9:41                  ▂▄█  │  safe area
│ ╭─────────────────────╮ ◯  │  search pill + filters button
│ │ ⌕ Search a place    │ ≡  │
│ ╰─────────────────────╯    │
│ [Sights][Food][Events]...→ │  layer chips (scroll), Safety layer is one of them
│                         ◎  │  locate
│        ·  map  ·        +  │  zoom
│     ●━━━●━━━━━━●        −  │  route preview
│ ╭────────────────────────╮ │
│ │ Where to?          ⌕   │ │  route sheet (peek, 3 snap heights)
│ │ Transylvania · 5 days ▶│ │  trip card → Preview
│ ╰────────────────────────╯ │
│  ◉ Map  Explore  Trips …   │  navigation (direction-specific)
└────────────────────────────┘
```

| Screen | Layout (top → bottom) | Primary action | Empty · Loading · Error |
| --- | --- | --- | --- |
| **Map home** | Search pill + filters button · layer chips (Sights, Food & coffee, Events, Nature, Safety layer, Police) · map · compact controls on the right (locate, zoom, reset north only when rotated) · route sheet peek · navigation | Search, then "Where to?" | **Empty search:** "No match for 'xyz'. Try a city, a landmark or coordinates like 45.64, 25.59." · **Loading:** sea-glass shimmer with "Loading map…" (existing spinner role kept) · **Error:** inline banner "The map didn't load. Retry." with search still usable · **Location denied or outside coverage:** "Location is off or outside the countries we cover. Pick a start on the map." |
| **POI card** | Drag handle · name · category + source chips · photo strip (3 + add) · comments row · actions · "1/3" pager when POIs overlap | Directions | **No photos:** "Be the first to add one" (signed-in) · **No comments:** "No comments yet" · **Loading:** photo skeletons · **Error:** "Couldn't load details. Retry." |
| **Route sheet + preview** | Start · stops (+ Add stop) · destination · "Avoid dangerous zones" switch · alternatives (time, distance) · Preview (secondary) · Start (route colour) · My routes link | Start | **Calculating:** route line pulses · **No route:** keep today's hint text, e.g. "Move the start closer to a road." · **Error:** message + Retry |
| **Route preview** | Same sheet: play/pause, replay, 1×/2×, progress bar with stop ticks. The camera follows the head; each stop pops in when reached. Ends on "Arrived · Replay". | Play | **Reduced motion:** no autoplay, final state shown, Play is user-triggered |
| **Navigation HUD** | Top: next turn (icon, distance, street) · bottom: ETA, distance left, voice chip (All directions / Danger alerts only / Off), End | End | **Danger ahead:** banner with warning icon and text, e.g. "Unlit stretch in 300 m". Never colour only. **Voice, signed-out:** chip shows "Sign in for voice" (as today). |
| **My routes** | Sheet list: name, from → to, distance; tap loads onto the map | Open route | **Empty:** "Saved routes appear here." · **Signed-out:** partial: sample row + sign-in prompt |

**Desktop:** the sheet becomes a 380 px floating panel at the top left (search, chips, route, trip card). Controls sit at the right edge. The coordinate/zoom badge returns as a small chip at the bottom left.

### 4.2 Explore · Local Pulse & Safety

```text
Sandbar (segments)          Postcard (shelves)             Dusk (bento, desktop)
┌─────────────────────┐    ┌─────────────────────┐    ┌───────────────┬───────────┐
│ Explore       ◔  ⛨  │    │ Explore (peach)  ◔  │    │ Tonight       │ Weather   │
│ [Events|Weather|Safe│    │ Happening nearby →  │    │ 3 events      │ 24° sunny │
│  ty]                │    │ [card][card][card]  │    │ [card][card]  │ 4 ideas   │
│ Nearby · Interested │    │ Good weather for →  │    ├───────────────┼───────────┤
│ [event row ]        │    │ [card][card][card]  │    │ Safety        │ Police    │
│ [event row ]        │    │ Stay safe           │    │ Calm nearby   │ 0.7 km    │
│ [event row ]        │    │ [status card]       │    │ [Report]      │ [112]     │
└─────────────────────┘    └─────────────────────┘    └───────────────┴───────────┘
```

| Screen | Layout (top → bottom) | Primary action | Empty · Loading · Error |
| --- | --- | --- | --- |
| **Explore home** | Header (greeting, bell, shield) · side-feature navigation (segments / shelves / bento tiles) | Open an event or activity | Per feature below |
| **Events** | Nearby / Interested(n) tabs · type chips (Music, Food, Outdoors, Culture) · event cards (date tile, title, venue, price, heart) · attribution footer | Open event | **Nearby empty:** "Nothing on near here this week. Widen the area or check Interested." · **Interested empty:** "No events marked yet. Tap the heart on an event." · **Loading:** card skeletons · **Error:** "Events didn't load. Retry." (matches existing retry) |
| **Event details** | Hero image · title · date/time · venue card · description · ticket links · Interested heart + "Remind me" 1 hour / 1 day / 1 week · attribution | Interested | **Signed-out:** heart asks to sign in, then resumes |
| **Weather activities** | Weather banner (temp, condition, wind, sunset) · 4–6 activity cards, each with a one-line reason ("Dry until 18:00") | Open activity | **No suggestions:** "Nothing fits this weather. Try Events." · **Error:** retry |
| **Safety** | Status card ("Calm around you · 2 low-intensity zones") · **Report a danger** (primary) · Show danger zones on the map · Nearby police (1/3/5/10 km, list with distance and directions) · Emergency numbers (112) | Report a danger | **No police in radius:** "None within 1 km. Try 3 km." · **Loading:** list skeleton · **Error:** retry |
| **Report form** | Five category tiles with icon + label (single-select, as today) · "Always a problem" switch (off reveals From/To `HH:mm`) · optional detail · "Using your current location" · Send | Send report | **Sending:** button spinner · **Success:** "Report sent" for 2 s, then close · **Error:** message, draft kept, Retry · **Signed-out:** Send asks to sign in and resumes |

Danger categories keep their five names: high crime rate, wild animals or stray dogs, no public lighting, people with bad intentions, difficult area to traverse. Each gets a rounded cartoon icon (section 6.7).

**Desktop:** Sandbar shows segments with a two-column list/detail; Postcard shows shelves beside a sticky "on this page" index; Dusk shows the bento dashboard and tiles open as side panes.

### 4.3 Trips & Groups

| Screen | Layout (top → bottom) | Primary action | Empty · Loading · Error |
| --- | --- | --- | --- |
| **Trips home** | Header · side-feature navigation (Groups · Plan · Saved) · "Your next trip" card · unread chip on groups | Open chat or Plan | **No trips:** "Plan your first trip. Pick where and when." |
| **Plan builder** | From / To · transport (plane / bus / train) · budget · date range · nights stepper · adults stepper · Find options. Results as sections: Tickets · Stays · Weather (forecast / historical) · Safety check · Hotlines · Places (attractions, restaurants, museums, coffee) · News (on request, as today) · Save plan | Find options, then Save plan | **Before search:** one example line · **Loading:** each section loads independently with its own skeleton · **No tickets:** "No direct trains on those dates. Try buses or shift a day." · **Section error:** retry in place |
| **Groups list** | Rows: avatar stack, name, last message, time, unread dot · New group | Open chat | **Empty:** "No groups yet. Start one and invite friends with a link." · **Signed-out:** sample row + sign-in prompt |
| **Group detail** | Members · invite link (copy/share) · current plan card · Open chat | Open chat | **Plan missing:** "No plan saved yet. Plan a trip together." |
| **Group chat** | Header (back, name, members, live state) · date separators · bubbles (text, image card, poll card with vote bars, quoted reply) · plan-saved system message with **View plan** · Photo and Poll buttons above the composer · text field · Send | Send | **Loading:** skeleton rows only when no cache · **Reconnecting:** slim bar "Catching up…" · **Failed send:** "Not sent · Retry · Discard" (existing outbox) · **Empty:** "Say hi to the crew. Share a place or start a poll." |

**Fast-loading chat (all directions).** Open from an in-memory cache of the last page for that group, so messages appear on the first frame. Show skeleton rows only when nothing is cached. Fetch newer messages by the existing sequence cursor and merge by message ID. Load older pages on scroll up. Show "Catching up…" as a slim bar, never a blocking spinner. Send optimistically with the existing client UUID so Retry cannot duplicate. Prefetch the most recent group when the Trips room gains focus. Render bubbles as memoised rows in an inverted list.

**Desktop:** Dusk and Sandbar put the group list and the open chat side by side (chat opens on the most recent group). Postcard keeps full-page chat but uses a wider centred column.

### 4.4 Journal (new)

| Screen | Layout (top → bottom) | Primary action | Empty · Loading · Error |
| --- | --- | --- | --- |
| **Journal home** | Header · New journal · trip cards (cover scene, title, destination, dates, linked-plan chip) | New journal | **Empty:** relaxed-traveler illustration, "Your trips live here. Start with a title and a destination." · **Signed-out:** one sample card + sign-in prompt · **Loading:** card skeletons · **Error:** retry |
| **Journal detail** | Cover · title · destination · dates · linked plan chip (opens the plan) · description · day timeline (proposed, A3) · Edit | Edit | **No description:** "Add a few words about this trip." |
| **New / edit journal** | Title (required) · destination · date range · description · link a saved plan (optional) · Save | Save | **Validation:** inline, "Add a title" · **Save failure:** form stays open, draft kept, Retry (never dismiss before success) |

### 4.5 Account & Preferences (compact)

| Screen | Layout (top → bottom) | Primary action | Empty · Loading · Error |
| --- | --- | --- | --- |
| **Account home** | Profile card (photo, name, email) · Interests (illustrated tiles, multi-select, check badge + label) · Notifications (reminder default 1 h / 1 d / 1 w, group plan updates switch) · Audio directions default (A6) · Help · Sign out (red text button) | Edit interests | **Photo upload error:** inline message + retry · **Signed-out:** sign-in card replaces the profile |
| **Notification inbox** | Grouped Today / Earlier · reminders and group plan updates · unread dot · Mark all read | Open item | **Empty:** "You're all caught up." |

---

## 5. Key flows

**(a) Open the app and find a place**

1. Signed out: the landing shows destination photography with one message and two CTAs (**Open the map**, **Continue with Google**). Signed in: the app opens on the map directly.
2. The map opens on the traveler's current country (Romania in the demos) with their dot and the search pill visible.
3. Tap search and type "Bra". Suggestions list places by name (or accept `lat, lng`).
4. Pick "Brașov". The camera flies there, a pin drops and the POI card rises.
5. If several POIs overlap, the pager cycles them (`1/3`).
6. Primary action on the card: **Directions**.
*Failure:* no match shows the empty text; location denied asks for a manual start.

**(b) Plan and start a route**

1. Tap **Directions** on a POI card, or **Where to?** in the route sheet.
2. Set Start (current location by default), optional stops, destination. Toggle **Avoid dangerous zones**.
3. The route draws with alternatives. **Preview** animates the path from start to end, stops pop in as the head reaches them.
4. Tap **Start**: the HUD shows the next turn, ETA and the voice chip.
5. A danger-zone alert appears as an icon and a sentence, plus haptics where available.
6. **End** returns to the sheet. Signed-in users can save the route to My routes.

**(c) Report a danger zone (quiet, fast)**

1. Sandbar: shield button. Postcard: compass, then Report. Dusk: edge handle.
2. The quick sheet offers Report a danger, Nearby police, Show danger zones, Call 112.
3. Report form: one of five categories, "Always a problem" switch (off reveals hours), optional detail, current location.
4. **Send** shows "Report sent" for two seconds and closes. A failure keeps the draft and offers Retry.
5. Signed-out users can open the form; Send asks to sign in and then resumes.

**(d) Plan a group trip**

1. Trips ▸ Groups ▸ **New group**: name, photo, invite link (copy or share).
2. Members join through the link; the member list updates.
3. Plan a trip: Bucharest → Brașov by train, dates, nights, adults; review tickets and stays.
4. **Save plan** ▸ "Save to Carpathian Crew". Connected members see a banner "Matei saved a plan · View plan" and a bell entry.
5. In chat, post a poll ("Saturday: Bâlea Lake or old town?"). Votes update in place.

**(e) First-time signed-out user hits a sign-in-only feature**

1. A guest opens Trips and sees the plan form with a "Browsing as a guest" bar. This is the partial experience.
2. They fill the form. **Find options**, **Save plan**, **New group** and **Open chat** ask to sign in.
3. The sheet says what they will get ("Sign in to find options") with **Continue with Google**. The draft is kept.
4. After sign-in the original action resumes and a toast confirms "Signed in as Ana".
5. Dismissing the sheet returns to the form with nothing lost.

---

## 6. Visual system

### 6.1 Colour roles (shared names, per-direction values)

| Role | Used for | Rule |
| --- | --- | --- |
| `bg`, `surface` | Page canvas, cards | Warm. Never pure grey, never dark. |
| `tint-*` | Pastel fills for chips, tiles, room fields | Always paired with `ink` text. |
| `ink`, `ink-2` | Headings and body, secondary text | ≥ 4.5:1 on every surface they sit on. |
| `primary`, `primary-ink` | Navigation, links, focus, selected state | `primary-ink` is the text version used on tints. |
| `route` | The route line, the Start button | Only the user's path uses it. |
| `danger`, `warn`, `safe` | Safety only | Never decorative; never the only signal. |

### 6.2 Palettes

| Token | **1 · Sandbar** | **2 · Postcard** | **3 · Dusk** |
| --- | --- | --- | --- |
| `bg` | `#F8F0E3` sand | One field per room (below) | `#FFF2EE` blush |
| `surface` | `#FFFDF9` | `#FFFFFF` | `#FFFFFF` |
| `ink` / `ink-2` | `#16313C` / `#4A616C` | `#0F3D3E` / `#35595A` | `#1D2757` / `#4A5382` |
| `ink-3` (placeholders) | `#5C707B` | not used | not used |
| `primary` | `#0065EB` brand blue | `#0A656B` teal | `#3347E0` ultramarine |
| `primary-ink` | `#0B4FBF` | `#0A656B` | `#3347E0` |
| Pastel tints | peach `#FFDCC8`, seafoam `#CFEFE4`, sky `#D8E8FA`, butter `#FFEFB8`, lilac `#E9E0F7` | **Room fields:** Map `#D3EBF6`, Explore `#FFDCC9`, Trips `#FFF0B3`, Journal `#F6D4DE`, Account `#CDEBDD` | apricot `#FFE2CF`, lilac `#EBE4FC`, mint `#D6F3E8`, sky `#DBEAFE`, rose `#FFD9E4` |
| `route` / `route-strong` | `#E8338F` / `#C81E7A` | same | same |
| `danger` / text on tint | `#D62839` / `#B81F2F` on `#FDE3E5` | same | same |
| `warn` / text on tint | `#F5A623` / `#8A5300` on `#FFEFC9` | same | same |
| `safe` / text on tint | `#1F9D77` / `#0E6B4F` on `#D3F1E5` | same | same |

Contrast (computed): every `ink`/`ink-2` pair on every surface and tint is 5.0–14.2:1. `primary` on `surface` 5.09:1 (Sandbar), white on `primary` 5.17–6.80:1, `route-strong` with white text 5.35:1, `danger` with white text 4.97:1. The route line itself (`#E8338F`) against its white casing is 3.96:1, which meets the 3:1 graphics threshold.

### 6.3 Route colour (answers Q20)

**Bougainvillea pink `#E8338F`**, drawn with a 2 px white casing and a soft glow. Chosen because it is warm and friendly, stands out on green land and turquoise water, and is the only warm hue not already used by danger (red, hue ≈ 355°) or warning (amber, ≈ 40°). Rejected: `#23012C` (near-black; disappears into labels and dark water), orange (collides with amber warnings), blue (collides with water and the interface colour). The line is backed by shape, not only colour: direction chevrons, round start and end pins, and numbered stops.

### 6.4 Safety visuals (answers Q23)

| Level | Cell on the map | Non-colour cue | Text label |
| --- | --- | --- | --- |
| High | Red fill, solid border | "!" badge | "High" |
| Moderate | Amber fill | Diagonal hatch, triangle badge | "Moderate" |
| Low | Pale butter fill | Dot pattern | "Low" |

The **Safety layer** is a chip with an eye icon, off by default so the map stays clean; a small count ("2 nearby") shows when zones are close. Navigation alerts use an icon and a sentence. Safety UI is calm until triggered: neutral card, sea-glass "Calm around you" status, red appears only on an active alert or the layer itself.

### 6.5 Typography

| | **Sandbar** | **Postcard** | **Dusk** |
| --- | --- | --- | --- |
| Headings | Gabarito 700–800 | Young Serif 400 | Bricolage Grotesque 700–800 |
| Body and UI | Figtree 400–700 | Hanken Grotesk 400–700 | Onest 400–700 |
| Packages to add | `expo-font`, `@expo-google-fonts/gabarito`, `@expo-google-fonts/figtree` | `@expo-google-fonts/young-serif`, `@expo-google-fonts/hanken-grotesk` | `@expo-google-fonts/bricolage-grotesque`, `@expo-google-fonts/onest` |

| Style | Phone / desktop (px) | Weight | Line height |
| --- | --- | --- | --- |
| Display (landing only) | 40 / 64 | 800 | 1.05 |
| Title 1 | 28 / 36 | 700 | 1.15 |
| Title 2 | 22 / 26 | 700 | 1.2 |
| Title 3 | 18 / 20 | 600 | 1.3 |
| Body | 16 / 16 | 400 | 1.45 |
| Label | 14 / 14 | 600 | 1.3 |
| Caption | 12.5 / 13 | 500 | 1.35 (floor 12) |

Romanian diacritics (ă â î ș ț) are present in all six families' Latin and Latin Extended subsets (the demos embed both). Display tracking −0.02em. Keep measure under 65 characters. On native, Expo Google Fonts ships static weights, so register each weight used.

### 6.6 Spacing, shape, elevation

- **Spacing:** 4-pt scale 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56 · 80. Screen padding 16 (phone) / 32 (desktop). Group gap 8–12, section gap 24–32.
- **Radius (very rounded):** pill 999 · input 16 · card 24 (28 on large tiles) · photo 20 · sheet top 32. Use `borderCurve: 'continuous'` on iOS except for pills.
- **Touch targets:** at least 44×44 (dock items and primary buttons 48).
- **Elevation:** three warm-tinted levels, written as RN `boxShadow`. `e1` `0 1px 2px rgba(80,50,20,.06), 0 2px 8px rgba(80,50,20,.06)`; `e2` `0 10px 28px -8px rgba(80,50,20,.22)`; `e3` `0 24px 56px -16px rgba(40,30,80,.35)`. No hard offset shadows.

### 6.7 Iconography

- **System icons:** Lucide, already a dependency (`lucide-react-native`). 24 px, 1.75–2 px stroke, round caps and joins, inside a 44 px hit area. SF Symbols are not used because they are Apple-only and the icon set must match on Android and web.
- **Danger categories:** five rounded, cartoonish duotone icons at 32 px: high crime rate = siren · wild animals or stray dogs = dog · no public lighting = lamp, off · people with bad intentions = hooded figure · difficult area to traverse = rocks and cone. Each always shows its label.
- **Map pins:** round badge with tail, category glyph inside, selected pin scales to 1.15 with a ring. Kinds: place, nature, food, event, police, stop, you.

### 6.8 Map style

The map is one **satellite, Google Earth style basemap** in all three directions: dark natural-colour terrain, white snow caps, deep-blue sea with depth shading, white dotted borders and white labels with a dark halo. The directions change only the **grade** (colour balance), never the style.

| Layer | Spec |
| --- | --- |
| Imagery | Satellite colour plus hillshaded relief. Land keeps its natural colour (forest green, steppe tan, rock grey). Rock and snow appear above a snow line that depends on latitude. |
| Water | Sea tinted by depth (shallow `#6A84B4` to deep `#354C8A`). Inland lakes and lagoons in a darker steel blue. Rivers as thin light-blue lines, major rivers heavier. |
| Borders | Country borders white dash-dot. Regional borders white dotted at lower opacity. |
| Labels | White with a dark halo. Hierarchy: country > region > city (by rank) > POI. Rank-based zoom thresholds and collision-aware decluttering. Water names in italic. |
| POIs | Category badges (section 6.7). Show fewer at low zoom. |
| Route | Glow, white casing, core in `route`. The not-yet-played part shows as a white dotted ghost. Stops are numbered. |
| Safety | Hex cells with a white outline, pattern and badge (section 6.4). |
| Grades | **natural** (Sandbar), **golden** (Postcard: warmer, softer contrast), **dusk** (Dusk: cooler, deeper shadows, optional flyover tilt). Same imagery with one colour-grade layer on top. |

**Country packs (A8).** A new country adds **data only**, never style or tuning: a bounding box, baked imagery, vectors and labels from Natural Earth, and optional content (places, POIs, danger zones). The same rules grade every country: the open-sea mask is a flood fill from the bounding-box edge, lakes come from Natural Earth polygons, dryness (steppe tan) comes from the satellite colour, and the snow line follows latitude. Romania, the Alps with northern Italy, and Greece with the Aegean were baked with **no per-country tuning**; see the proof images below.

**Feasibility.** A satellite basemap is a raster source in MapLibre with the vector overlays (borders, labels, route, hexes, markers) drawn on top, on web and native. Grades map to the raster paint properties `raster-saturation`, `raster-contrast`, `raster-brightness-*` and `raster-hue-rotate`. Route animation: update a sliced LineString per frame, which works on both renderers (`line-trim-offset` can replace it where supported). Photo-bubble stops are HTML markers on web and marker views on native. **Imagery:** the demo imagery is a baked stand-in built from NASA Blue Marble Next Generation (public domain), open elevation tiles (Terrarium, SRTM/GEBCO derived) and Natural Earth (public domain). **Production needs a licensed satellite tile source** and a size and caching plan. **Sharpness and 3D.** The demo draws one baked image (about 430 m per pixel at Romania's latitude) and tilts it with CSS, so zooming in looks soft and the tilt has no real height. The app loads tiles per zoom level, so detail keeps increasing as you zoom (free Sentinel-2 based mosaics are about 10 m per pixel; commercial providers offer sub-metre detail in many areas). Real 3D relief (`terrain` with a `raster-dem` source, plus `sky` and `pitch`) works in MapLibre GL JS on web (terrain from 2.2, sky from 4.5; the app uses 6.x) but is **not supported by MapLibre Native on Android and iOS** according to the MapLibre style-spec support tables (the terrain request, maplibre-native#252, has been open since 2022). On phones the flyover is therefore a tilted satellite view without rising mountains. `src/map/style.ts` strips raster, DEM, `fill-extrusion` and `terrain` today, and the frontend README lists elevation and 3D terrain as out of scope, so enabling them is a deliberate scope change.

![Same style, three country packs, no per-country tuning](./ui-demos/map-packs/map-proof.jpg)

### 6.9 Motion

Subtle in the app, expressive on the landing. Durations: 120 / 200 / 320 ms, route preview 6–9 s. Easing: exponential ease-out `cubic-bezier(.2,.8,.2,1)`; the dock indicator uses a soft spring. One authored moment per direction: Sandbar, the dock indicator and the glass cards that switch scenes. Postcard, the tile that expands into its room. Dusk, the route console with the optional flyover tilt. Reduced motion: no autoplay, no parallax, crossfades only, route preview starts on Play.

### 6.10 Illustration and imagery

The landing pages use real destination photography from Wikimedia Commons (CC0, CC BY or CC BY-SA only), inlined as WebP at 170 KB or less each. Every landing has a **Photo credits** link that opens title, author, licence and source. Rules for any photo: a dark scrim behind white text (bottom-up and left-in, `rgba(8,16,40,.5 → .85)`) so text keeps 4.5:1; a focal point per photo so phone crops keep the subject; one credits manifest in the app. For production use `expo-image` with blurhash placeholders and keep the attribution list current (BY-SA needs share-alike on adaptations, so consider licensed stock for marketing pages). Empty states use one calm illustration of the relaxed traveler, never a mascot.

---

## 7. Components

| Component | Variants | States | Build notes |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost, route, danger text · 44 / 48 / 56 | default, pressed, focus, disabled, loading | `Pressable`, `boxShadow`, spinner replaces label, width fixed while loading |
| Icon button | glass, solid, tint · 44 | + selected, badge | Needs `accessibilityLabel` |
| Chip | filter toggle, choice, status | selected (check icon + fill), disabled | Never colour-only selected state |
| Segmented control | 2–4 segments, optional badge | selected, pressed | `@expo/ui` SegmentedControl is optional |
| Search pill | map, command | idle, focused with suggestions, loading, no result | Accepts place or `lat, lng` as today |
| Cards | POI · event (row, poster, tile) · activity · group row · plan · journal | default, pressed, skeleton | One radius scale; photo with translucent caption |
| Sheet | bottom (peek / half / full), side panel (desktop) | closed, open, dragging | Custom `Animated` or expo-router sheet |
| Navigation | dock · rail · hub + compass · top bar · switcher | active, badge, focus | Custom tab bar through Expo Router |
| Map pins | place, nature, food, event, police, stop, you, photo bubble | default, selected, clustered | Constant on-screen size at any zoom |
| Safety | status card, category tile, hex legend, police row, quick sheet | calm, alert | Every state has icon and label |
| Chat | bubble, image card, poll card, quote, composer, skeleton | sent, pending, failed, reconnecting | Reuses existing outbox and WebSocket logic |
| Feedback | toast, banner, inline error, empty state, skeleton | — | `aria-live` for toasts |
| Forms | text field, stepper, date range, switch, interest tile | error, disabled, focus | Visible focus ring, 44 px minimum |
| Landing | glass bar, scene, carousel card, phone mock | active, hover, focus | Needs `expo-blur` or `expo-glass-effect` plus a web fallback |

---

## 8. Migration plan

Each step is one pull request, leaves the app working, and runs `npm run lint`, `npm run typecheck` and `npm test` from `frontend/`. Steps 2, 4 and 7 sit behind `EXPO_PUBLIC_UI_V2` until they reach parity. Today there is no `src/theme`, `src/ui` or `src/navigation` folder, so those are new.

| # | Step | New files | Edited files |
| --- | --- | --- | --- |
| 0 | **Tokens and fonts** (no visual change) | `src/theme/tokens.ts`, `src/theme/fonts.ts`, `src/theme/index.ts` | `package.json`, `src/app/_layout.tsx` (load fonts, hold the splash) |
| 1 | **UI primitives** | `src/ui/Button.tsx`, `IconButton.tsx`, `Chip.tsx`, `SegmentedControl.tsx`, `Card.tsx`, `Sheet.tsx`, `Avatar.tsx`, `Badge.tsx`, `Skeleton.tsx`, `EmptyState.tsx`, `Toast.tsx` | none (new code only) |
| 2 | **Compartment shell** | `src/navigation/AppShell.tsx`, `compartments.ts`, `GlobalActions.tsx` (+ the chosen direction's nav component) | `src/app/_layout.tsx` (wrap non-map routes) |
| 3 | **Landing and intro** | `src/landing/LandingScreen.tsx`, `IntroScenes.tsx`, `src/landing/scenes/*`, `src/app/landing.tsx` | `src/app/index.tsx` (signed in → `/map`, signed out → `/landing`) |
| 4 | **Map chrome** | `src/map/chrome/SearchBar.tsx`, `LayerChips.tsx`, `MapControls.tsx`, `RouteSheet.tsx`, `PoiCard.tsx`, `TripPreviewCard.tsx` | `src/map/MapScreen.tsx` (split the 1,613 lines; replace hamburger with shell nav), `PoiFilters.tsx` |
| 5 | **Map style v2 and route preview** | `src/map/routePreview.ts`, `tests/routePreview.test.mjs` | `src/map/style.ts`, `src/map/MapCanvas.tsx`, `MapCanvas.web.tsx` |
| 6 | **Explore compartment** | `src/explore/ExploreHome.tsx`, `src/explore/SafetyPanel.tsx`, `src/app/explore/index.tsx` | `src/events/pages/EventsScreen.tsx`, `src/recommendations/pages/RecommendationsScreen.tsx`, `src/map/NearbyPolicePanel.tsx` (restyle, keep routes) |
| 7 | **Safety quick access** | `src/safety/SafetyQuickSheet.tsx`, `src/safety/ReportForm.tsx` | `src/dangerous-zone/components/DangerousZoneModal.tsx` (reuse API), remove the floating `DangerousZoneButton` from the map once the sheet ships |
| 8 | **Trips and groups** | `src/tripplan/pages/TripsHome.tsx`, `src/tripplan/api/chatCache.ts`, plan-form and result-section components in `src/tripplan/components/` | `TripPlanningScreen.tsx` (split 1,514 lines), `GroupChatScreen.tsx` (cache, inverted list, memo rows), `TripGroupsScreen.tsx` |
| 9 | **Journal** (blocked on the API contract) | `src/journal/api/journal.ts`, `pages/JournalHome.tsx`, `JournalDetail.tsx`, `JournalForm.tsx`, `src/app/journal/index.tsx`, `[id].tsx` | none |
| 10 | **Account and inbox** | `src/notifications/inbox.ts`, `src/notifications/InboxScreen.tsx` | `src/profile/pages/ProfileScreen.tsx`, `src/preferences/pages/PreferencesScreen.tsx`, `src/events/components/ReminderBanner.tsx`, `src/tripplan/api/groupPlanNotifications.ts` |
| 11 | **Polish and remove legacy** | none | Old menu styles in `MapScreen.tsx`, accessibility pass, READMEs (`frontend/README.md`, feature READMEs) |

---

## 9. Risks and open questions

### Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Safety feels less visible without the red map button | Slower reaction under stress | Same position on every screen, call 112 in the quick sheet, test with five people walking outdoors before removing the old button (step 7) |
| Map richness exceeds MapLibre limits | Demos over-promise | Ship the satellite raster, palette, labels, route glow and markers first; treat terrain and flyover as a later, web-first phase (MapLibre Native has no terrain yet) |
| Satellite imagery licence, size and cost | Legal exposure, slow loads, bills | Pick a licensed tile provider before build, cache tiles per region, load only the visible area; the demo imagery is a stand-in |
| Photo licences (CC BY, CC BY-SA) | Attribution or share-alike breach | Credits link on every landing, one manifest, licensed stock for marketing if the team prefers |
| Country packs drift (a country needs hand tuning) | Inconsistent look, slow rollout | Keep the grading rules country-agnostic, add data only, review each new pack against the proof images |
| Pastels in direct sunlight | Low legibility outdoors | Keep text on `ink`, test outside, offer bold text through system settings |
| Fonts on native (static weights, diacritics) | Layout shifts, missing ș ț | Load only used weights, hold the splash until ready, check Romanian strings on device |
| Journal API is undefined | Step 9 blocked | Agree the contract for `journal_trips` first; ship trip-level only (A3) |
| Notification inbox has nowhere to persist | Inbox empty on reinstall | Local-first v1 (A4), backend later |
| Chat speed depends on the server too | UI cache alone is not enough | Keep cursor pagination, measure time to first message before and after |
| Splitting 1.6k-line screens | Regressions | Small PRs, behaviour-preserving extraction, node tests for pure logic |
| Bundle size from art | Slower startup | Share scene components, lazy-load landing, WebP for photos |
| Direction 2 adds a tap | Slower for experts | Live chips on Hub tiles and the quick-actions tray |
| Direction 3 is the densest | More new components | Build bento tiles from the same card primitives |

### Open questions for the team

1. Which direction wins, or which hybrid? A natural one is Sandbar navigation, Postcard room colours and Hub as an optional "Home" tab, Dusk's desktop master-detail.
2. Is bougainvillea pink acceptable as the route colour, given brand blue stays for the interface?
3. Landing on native: every signed-out launch, or once?
4. Should the map keep a hidden quick-report gesture (for example long-press the shield) in addition to the quick sheet?
5. Safety layer default: off everywhere, or on inside a city with recent reports?
6. Journal v1 scope: trip-level only, or entries and photos?
7. Keep a saved voice-direction default in Account?
8. Can the team share the real Figma file and logo so the placeholder traveler mark can be replaced?
9. Photography source and licence for the landing and POI cards?
10. Is the desktop master-detail for Trips worth the extra work in the first release?
11. Should emergency numbers stay in both Safety and the trip briefing?
12. Which satellite imagery provider, and which countries launch after Romania?

---

## Appendix: preview the demos and vote

Open [ui-demos/index.html](./ui-demos/index.html) in any modern browser. No server, build or install is needed; each demo is a single file (1.7 to 3.1 MB, because fonts, map imagery and photos are inlined) that also works on its own, offline.

- **Viewport:** the toggle above the stage switches Mobile (390 px) and Desktop (1440 px). Desktop scales down to fit narrower windows. On a real phone or a window under 700 px the demo fills the screen without the frame.
- **Signed out / Signed in:** Signed out shows the landing, **Open the map** enters as a guest, **Continue with Google** (or the toggle) signs in. Signing out from Account returns to the landing.
- **Landing photos:** ten Wikimedia Commons photographs (CC0, CC BY, CC BY-SA, public domain). Each landing has a **Photo credits** link with author, licence and source. The "matterhorn" slot uses the Bietschhorn, because no suitable Matterhorn photo was found.
- **Map:** the same satellite style in every demo. Drag, scroll or pinch to move and zoom; the route preview plays once on arrival and can be replayed from the preview bar. The Dusk demo starts flat and sharp like the others and adds an optional Flyover toggle (a CSS tilt of the same image, so it has no real relief). Map proof images for three country packs are in [map-packs/map-proof.jpg](./ui-demos/map-packs/map-proof.jpg).
- **Deep links:** every demo reads the URL hash, for example `demo-1.html#vp=desktop&auth=in&page=explore&sub=safety`. Keys: `vp` (`mobile` / `desktop`), `auth` (`out` / `in`), `page` (`landing` / `map` / `explore` / `trips` / `journal` / `you`), `sub` (room-specific, for example `event:e1`, `chat:g1`, `plan`, `weather`, `safety`, a journal id, or `new`).
- **Sample data:** all content is illustrative. Names of businesses, prices and dates are fictional.

### Vote sheet (score 1–5 per demo)

| Criterion | 1 · Sandbar | 2 · Postcard | 3 · Dusk |
| --- | --- | --- | --- |
| Visual appeal | | | |
| Clarity: always know where I am | | | |
| Speed to each compartment | | | |
| Safety: fast to reach, calm to look at | | | |
| Group chat opens fast | | | |
| Map and route preview excitement | | | |
| Desktop ergonomics | | | |
| Build effort (5 = easiest) | | | |

