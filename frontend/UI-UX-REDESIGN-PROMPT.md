# WalkAround UI/UX Redesign Prompt

A shared, living prompt for generating UI/UX redesign proposals for the WalkAround app with an AI model. Anyone on the team can edit it, add answers or reference screenshots, and re-run it to produce a new design variant.

## How to use this file

1. Fill in **Part 3 (Owner Questionnaire)**. Unanswered questions are fine, but the model must then state its assumptions.
2. Add reference screenshots or Figma links in **Part 4**.
3. Give the model the whole file. Use the same file for every model and every variant, so results are comparable.
4. Once a variant's compartments and navigation look right, ask the AI to build a **throwaway interactive demo** (for example, a standalone clickable HTML prototype with a Mobile / Desktop toggle, or an isolated preview screen) showing your 3–4 hero screens (Map + navigation shell, Safety/Report flow, Trip Planning, Events/Groups). Let the team click through it, compare density and thumb reach, iterate fast, and **use screenshots of the approved demo as the visual spec** for your real Expo PRs.
5. Record each run in **Part 7 (Variant Log)**. Change only a few things between runs, and note what you changed.
6. To contribute an idea, edit Part 3 or Part 5 and add a line to the log. Don't create a private copy.

> Models differ a lot in design taste. Running the same prompt on several models (for example Claude Sonnet 5.5, Gemini 4 Neon and GPT-6.1 Sol) is a cheap way to get varied options. Pick models explicitly so you know which one produced which variant.
>
> **Tip (skills + browser verification):** Combine UI/UX design skills (such as `frontend-design`, `expo-native-ui`, `expo-design-system`, and `impeccable`) with **visual browser inspection**—running `npm run web` and letting the agent view/screenshot the running app at mobile width (~390px) and desktop width (~1440px) catches overflow and clutter that code review alone misses.

---

## Part 1: Brief for the model

### Your role

You are a senior product designer and UX lead who also understands React Native/Expo constraints. Propose a redesign of the WalkAround app's UI and UX. Be opinionated, but explain every major decision in one or two sentences.

### The goal

WalkAround looks fairly generic, and its UX feels cluttered because many features sit together with little structure. The goal is a **more seamless, more distinctive app experience**, built on this idea:

- **Compartmentalize around the main features.** Each main feature gets a clear "home" with its own focused experience.
- **Side features live inside their main feature.** Smaller, secondary features appear as contextual sub-features of a main one. They are not peers in a long flat menu.
- A user should always know which area they are in, what they can do next, and how to get back.

The team is not made up of professional designers, so your output must be concrete enough to build from: exact layouts, hierarchy, component descriptions and flows. Avoid vague advice such as "make it cleaner".

### About the app

WalkAround is a cross-platform travel and safety companion for **Romania** (the initial map coverage). It is built with Expo/React Native for iOS, Android and web, with a MapLibre map as its centerpiece. The map screen (`/map`) is the app's entry point and works without signing in. Several features need sign-in.

Tone and product personality come from the logo concept: *a relaxed traveler exploring the world with WalkAround.*

### What exists today

This list comes from the repository documentation and code. It describes current behavior. Do not invent features, and do not remove any without saying so.

**Current navigation.** The map fills the screen. A floating hamburger menu at the top left opens a vertical list of: Map filters, Explore map, Nearby police stations, Plan a trip, Weather activities, Route Search, My Routes (signed-in only), Upcoming events, and Account/Sign in. Other controls: zoom and reset-north buttons on the right, a location button, a search field with place suggestions (place name or `lat, lng`), a "Plan a trip" shortcut, a danger-zone report button, a coordinate/zoom badge, and a global in-app notification banner.

| Area | What it does today | Needs sign-in |
| --- | --- | --- |
| **Map exploration** (`/map`) | Pan/zoom map, location centering, place and coordinate search, tap or long-press to select a POI and place a pin, cycle between nearby POIs, map filters (POI types, event types). | No |
| **POI details** | Detail band with name, category, sources, photos (view/add/delete), public comments (post/edit/delete/report). | Viewing: no. Posting: yes |
| **Routing and navigation** | Route search between points with stops, route drawn on the map, turn-by-turn navigation with optional voice directions (all directions, danger-zone alerts only, or off), saved routes ("My Routes"). | Saved routes and audio: yes |
| **Safety** | Report a dangerous zone (5 categories: high crime rate, wild animals or stray dogs, no public lighting, people with bad intentions, difficult area to traverse), see danger zones as a heatmap with live updates, tap a zone for its intensity and categories, find nearby police stations by radius (1/3/5/10 km). | Reporting: yes |
| **Trip planning** (`/trip-plan`) | Plan by plane, bus or train with budget, dates, nights and number of adults. Includes a ticket list, accommodation search, destination weather (forecast and historical), country emergency hotlines, a safety check, destination news, places to visit (attractions, restaurants, museums, coffee shops), and saving a trip preset. | Yes |
| **Trip groups** | Create and edit groups, invite members by link, save and pick a current group plan, group chat (text, images, polls, live updates), and live notification when a plan is saved. | Yes |
| **Upcoming events** (`/events`) | Nearby and Interested tabs, event details, ticket links, an "interested" heart, and in-app reminders (1 hour, 1 day or 1 week before). | Yes |
| **Weather activities** (`/recommendations`) | Weather-based activity recommendations. | Check current behavior |
| **Account** (`/account`, `/preferences`, `/login`, `/register`) | Google sign-in and registration, profile (photo and details), interests/preferences, logout. | n/a |
| **Private trip journal** | **In development.** The backend has a `journal_trips` migration (title, description, destination, dates, optional link to a saved plan). No frontend screen exists yet. *Owner confirmed in Part 3: design for it as its own compartment.* | Yes |

**Platform notes.** Everything must work on a phone (touch, small screens, safe areas) and on a desktop browser. Expo Router routes live in `src/app/`, and feature screens live in their feature folders.

### Existing design direction (keep unless the questionnaire says otherwise)

From [README.md](./README.md), "TO BE ADDED":

- **Primary:** bright blue `#0065EB` for brand, action buttons and interactive text.
- **Secondary:** bright red `#FF0000` for danger zones, the report button and logout; the README also specifies `#23012C` for the route line on the map.
- **Neutrals:** white and light grays for backgrounds, map base and inputs; dark grays for outlines and supporting detail.
- **Map:** Waze-like palette (simple, elegant colors). The map style is customized: blue water, white roads, gray buildings, green land.
- **Icons:** rounded corners; a simple, cartoonish style for dangerous-area report types.
- **Figma:** [WalkAround Figma file](https://www.figma.com/design/2ioH2AXPaJgpHuhT7ArsQZ/Walkaround?node-id=13-151&t=oYchqovdhky94ITE-1), the starting point for visual design.
- Features may add colors when they fit the overall palette.

### Constraints you must respect

- Cross-platform: iOS, Android and web from one React Native/Expo codebase. Don't propose anything that only works on one platform without a fallback.
- The map remains the core of the app and stays usable without signing in.
- Keep all existing functionality reachable. Reorganizing is fine; silently dropping features is not.
- Safety features (danger reporting, danger alerts, police lookup) must stay **fast to reach**, even under stress or when walking.
- Don't change authentication behavior or backend contracts. This is a UI/UX task.
- Prefer designs that reuse the existing component structure and screens. Say so clearly when a design needs a new route or screen.
- Accessibility: sufficient contrast, readable text sizes, touch targets of at least 44 px, no color-only meaning, and screen-reader labels.
- The design must stay buildable with React Native primitives and common Expo libraries. Say what you'd add if it needs more.

### How to work

1. **Take your time and aim for a studio-grade, professional product.** Think deeply through visual hierarchy, color harmony, spacing rhythm, typography, realistic travel copy, empty/error states, and mobile + desktop ergonomics before producing output. Do not rush or emit generic, template-looking boilerplate.
2. **Read first.** Study Part 3 (answers), Part 4 (screenshots, Figma links, and FindPenguins reference) and Part 5 (team notes). Treat explicit answers as directional requirements—and when asked for multiple demos, explore creatively within that warm, uncluttered, user-friendly direction.
3. **Scope to the requested phase.** If the user asks for a specific phase (for example Phase A architecture only, or Phase B interactive HTML demos only), dedicate full depth and polish to that phase rather than skimming everything at once.
4. **Ask before guessing.** List the most important unanswered questions. If you can't ask, state your assumptions explicitly and mark them "ASSUMPTION".
5. **Then design.** Produce the requested deliverables with concrete, build-ready detail.
6. **Explain trade-offs.** For each major decision, say what you chose, what you rejected and why.

### Deliverables

1. **Design concept:** a short statement of the experience, personality and the single main idea behind the redesign.
2. **Information architecture:** the proposed *main features* (the compartments) and the *side features* under each one, as a tree. Say where each current feature moves, and mark anything new, merged or removed.
3. **Navigation model:** how the user moves between main features (for example bottom tabs, a hub, a bottom sheet, a side drawer), how they get back, and where global actions (search, report danger, account, notifications) live. Cover both mobile and desktop web.
4. **Key screens:** for each main feature's home and the 2–3 most important sub-screens, give layout (top to bottom), the components in it, the primary action and the empty, loading and error states. Describe them precisely enough to build, or give simple ASCII wireframes.
5. **Key flows:** step by step for (a) opening the app and finding a place, (b) planning and starting a route, (c) reporting a danger zone, (d) planning a group trip, (e) first-time signed-out user hitting a sign-in-only feature.
6. **Visual system:** color tokens (extend the palette above, or propose changes with reasons), typography scale, spacing, corner radius, elevation, iconography and motion.
7. **Components:** the reusable pieces (buttons, cards, sheets, chips, headers, tab bar) with their states.
8. **Migration plan:** the order to build this in, so the app stays working after every step, with each step small enough for one pull request. Name the files and folders each step touches.
9. **Risks and open questions** for the team.

Don't change any production app code during the initial proposal—produce the design and plan only, unless the team explicitly asks for implementation or a throwaway interactive demo (for example, a standalone clickable HTML prototype with a Mobile / Desktop toggle, or an isolated preview screen covering the 3–4 hero screens: Map + navigation shell, Safety/Report flow, Trip Planning, and Events/Groups). When implementing or polishing real screens, pair design skills with visual browser inspection (`npm run web` at ~390px mobile and ~1440px desktop widths) to catch overflow and clutter early.

---

## Part 2: Why we're doing this (owner's context)

- The app looks pretty normal.
- The UX feels cluttered, with many features on top of each other.
- We want a seamless experience by compartmentalizing around the main features, with the side features nested inside them.
- We are not design artists, so we need a strong, detailed brief and templates to guide the AI.
- The team should be able to jump in, refine the prompt and generate several versions to compare.

---

## Part 3: Owner Questionnaire

Please answer as much as you can. Short answers are fine. Tick boxes with `[x]`, and use "Notes" for anything else. Unanswered questions become assumptions in the model's output.

### 3.1 Users and purpose

1. **Who is the main user?**
   - [ ] Tourists visiting Romania
   - [x] Locals exploring their own city
   - [x] Solo travelers who care about safety
   - [x] Groups and friends planning trips together
   - [x] Other: Travelers navigating or planning to navigate a foreign city.
2. **In one sentence, what is the app for?**
   Answer: WalkAround is an all-in-one travel app for users who want a seamless experience navigating a foreign city or planning to navigate one, bringing together mapping, local discovery, safety, trip planning, and journaling.
3. **What is the single most important thing a user should be able to do in the first 10 seconds?**
   Answer: Decide which main feature of the app they want to use and immediately be presented with all the content they need for that section—for example, jump into group chat and load chats fast, check public/local info, or create a trip. Centralize the app around the main features so every interaction inside subcategories feels seamless.
4. **Where is the app used most?**
   - [x] Walking outdoors on a phone (one hand, sunlight, quick glances)
   - [x] Planning at home on a phone
   - [x] Planning at home on a desktop browser
   - [ ] Other:

### 3.2 Main features vs. side features

5. **Which features are the *main* ones (each gets its own compartment)?** Choose 3–5.
   - [x] Map exploration *(grouped with Routing & navigation)*
   - [x] Routing and navigation *(grouped with Map exploration)*
   - [x] Safety (danger zones, police) *(grouped with Events & Weather activities)*
   - [x] Trip planning *(grouped with Trip groups & chat)*
   - [x] Trip groups and chat *(grouped with Trip planning)*
   - [x] Events *(grouped with Weather activities & Safety)*
   - [x] Weather activities *(grouped with Events & Safety)*
   - [x] Trip journal *(yes — design for it as its own compartment)*
   - [x] Account and preferences *(smaller utility area, as in most apps)*
   - [x] Other (exact 5-compartment grouping):
     1. **Map & Routing** (Map exploration + Routing & navigation + Saved routes)
     2. **Explore / Local Pulse & Safety** (Events + Weather activities + Safety)
     3. **Trip Planning & Groups** (Trip planning + Trip groups & group chat)
     4. **Trip Journal** (Private trip journal)
     5. **Account & Preferences** (Smaller profile/settings area)
6. **Which features are *side* features (nested inside a main one)?** Suggest where each belongs.
   Answer: Go creative and propose 2–3 distinct demo variants for how side features and sub-flows live inside the 5 compartments above so the team can pick the best one.
7. **Are any current features unimportant enough to hide, merge or remove?**
   Answer: Keep all existing features reachable, but reorganize and merge them cleanly into the 5 compartments above (explore 2–3 approaches in the demos).
8. **Should the main features stay equal in weight, or is one the "home base" the others orbit around?**
   - [ ] Equal weight
   - [x] The map is home base and everything else orbits it
   - [ ] Other:

### 3.3 Navigation

9. **Preferred main navigation pattern on mobile?**
   - [ ] Bottom tab bar
   - [ ] Hub/dashboard screen with large feature tiles
   - [ ] Map always visible with bottom sheets for everything else
   - [ ] Side drawer or hamburger menu (as today, but better organized)
   - [x] Let the model recommend
   - [ ] Other:
10. **Preferred navigation pattern on desktop web?**
    - [ ] Persistent left sidebar
    - [ ] Top navigation bar
    - [ ] Same as mobile
    - [x] Let the model recommend
11. **Should the map stay visible behind most features, or should features be full-screen pages?**
    Answer: The map should **not** be visible behind other pages; non-map compartments should be clean full-screen pages.
12. **Where should "report a danger" live?**
    - [ ] A floating button always visible on the map (as today)
    - [x] Inside the Safety compartment only *(note: keep safety fast to reach, yet minimal so it never clutters the map or draws excessive visual attention; see Q25 and Q35)*
    - [ ] Both
    - [ ] Other:

### 3.4 Look and feel

13. **Pick up to 5 words for the feeling of the app.**
    Examples: friendly, calm, adventurous, playful, trustworthy, minimal, bold, premium, energetic, cozy, serious, professional.
    Answer: friendly, trustworthy, calm, adventurous, clean.
14. **Which direction fits best?**
    - [ ] Clean and minimal (lots of white space)
    - [ ] Playful and cartoonish (matches the report icons)
    - [ ] Modern and bold (large type, strong color blocks)
    - [ ] Soft and friendly (rounded, pastel accents)
    - [ ] Mix:
    - [x] Let the model propose 2–3 distinct directions *(leaning warm, visually engaging, and uncluttered)*
15. **Light mode, dark mode, or both?**
    - [x] Light only
    - [ ] Dark only
    - [ ] Both, with a system toggle
    - [ ] Both, with a manual toggle
16. **How dense should screens be?**
    - [ ] Airy: few items per screen, big touch targets
    - [x] Balanced
    - [ ] Compact: more information per screen
17. **Shape language?**
    - [x] Very rounded (pills, large radius)
    - [ ] Moderately rounded
    - [ ] Mostly sharp
18. **Should the app show a visible personality (mascot, illustrations, playful copy, the "relaxed traveler" from the logo)?**
    Answer: Subtle relaxed-traveler personality—friendly copy and clean illustrations in onboarding/empty states, without heavy mascot clutter.

### 3.5 Color, type and icons

19. **Is the current palette final?**
    - [ ] Yes: keep blue `#0065EB`, red `#FF0000`, the neutrals and the route color
    - [ ] Keep blue and red, but the model may add accent colors
    - [x] Open to a new palette
    - [x] Other: Prefer a **warm, beach-inspired pastel color palette** for app surfaces and chrome, with rich, lively color where it belongs (map and navigation) and subtle warm tones across the rest of the experience (inspired by FindPenguins).
20. **The README calls `#23012C` a "vibrant purple", but it is a very dark purple, so the route line on the map may be hard to see. Keep it, or choose a more vibrant purple?**
    Answer: Choose a fitting, friendlier warm color—it does not need to be purple. Make sure it stands out clearly against the map and stays distinct from danger indicators.
21. **Typography preference?**
    - [ ] System default fonts
    - [ ] A friendly rounded sans-serif
    - [ ] A geometric modern sans-serif
    - [x] Let the model recommend (web fonts must also work on native)
22. **Icons: keep the rounded-corner style, or something else (outlined, filled, duotone, illustrated)?**
    Answer: Feel free to explore here, keeping icons visually engaging and cohesive with the warm theme.
23. **How should safety be shown visually?** For example, red for danger only, softer warning tones, or a distinct "safety layer".
    Answer: Red for high danger/alerts, softer amber/orange warning tones for moderate zones, and a toggleable safety layer with clear non-color icons and labels. Keep safety UI minimal and calm unless actively triggered.

### 3.6 Map and core screen

24. **How much of the screen should the map occupy on the main screen?**
    - [ ] Full screen with floating controls (as today)
    - [ ] Map plus a persistent bottom sheet
    - [ ] Map plus a side panel on desktop
    - [x] Let the model recommend
25. **Which map controls matter most?** Rank or list them.
    Candidates: search, my location, filters, route, report danger, zoom, compass, trip planner shortcut.
    Answer: 1. Search, 2. Report danger *(minimal / non-cluttering—explore placing it inside Safety vs. a subtle quick trigger across variants)*, 3. Route, 4. My location, 5. Filters, 6. Zoom & compass (compact).
26. **Should the map style change with the redesign (colors, POI icons, label density)?**
    Answer: Yes. Explore a richer, visually exciting scenic map aesthetic (inspired by FindPenguins or Google Earth where feasible within MapLibre constraints) with polished POI icons and clear label hierarchy, plus optional trip-route animation from start to end location (bonus).

### 3.7 Behavior and flows

27. **Signed-out users: what should they see when they reach a sign-in-only feature?**
    - [ ] A locked preview and a sign-in prompt
    - [ ] Hide the feature until signed in
    - [x] Allow a partial experience, then ask to sign in
    - [ ] Other:
28. **Onboarding: should there be a first-run walkthrough or intro screens?**
    Answer: Intro scenes are a must, **but only for the landing page area** (signed-out / first arrival). When the user is logged in, the map should be displayed directly.
29. **Home/landing: what should users see after opening the app?** (For example the map directly, a dashboard, "continue where you left off".)
    Answer: When signed out / arriving at the landing page: a scenic travel landing page with intro scenes on **both web and mobile** (inspired by the Travelog/Alpine/World Tours Figma links combined with [FindPenguins](https://findpenguins.com/)) with an immediate CTA into the Map and compartments. When signed in: open directly to the Map.
30. **Notifications and reminders: should there be a notification center or inbox, or keep the transient in-app banners?**
    Answer: Both—a compact notification inbox/bell for reminders and group plan updates, plus transient in-app banners for live alerts.
31. **Motion: how much animation?**
    - [ ] Minimal
    - [x] Subtle transitions and feedback *(for the main app)*
    - [x] Expressive and playful *(something between subtle and expressive for the landing page, plus bonus animation of a planned trip path from starting location to end location)*
32. **Languages: is the interface Romanian, English, or both? Should the design leave room for longer translated text?**
    Answer: English only.

### 3.8 Inspiration and boundaries

33. **Apps you like the look or feel of (and what you like about each).**
    Examples: Waze, Google Maps, Airbnb, Citymapper, Komoot, Wanderlog, Apple Maps, Duolingo.
    Answer:
    - The Figma templates linked in Part 4 (`TravelSafe`, `Traver`, `Alpine`, `Travelog`, `World Tours`).
    - **[FindPenguins](https://findpenguins.com/):** closest overall match to the desired feeling—especially its landing page (combine with the Figma landing links), its intuitive visual design, and its balance of vibrant color where it counts (map & navigation) paired with calm, warm/pastel tones across the rest of the app. Bonus points for animating a planned trip from starting location to end location (like FindPenguins) and giving the map a richer FindPenguins / Google Earth-inspired visual feel if feasible with MapLibre.
34. **Apps or styles you do *not* want to resemble.**
    Answer: Cluttered map overlays, cramped dense forms, overly corporate or sterile dark-gray UIs.
35. **Hard rules or non-negotiables not covered above.**
    Answer: Keep all existing features reachable; keep safety fast to access yet minimal (it should not clutter the visual experience or draw too much attention); keep everything seamless across iOS, Android, and Web.
36. **How will we judge which variant is best?** For example, user testing, a team vote, task completion speed, how it looks.
    Answer: Compare 2–3 clickable visual demos as a team and vote on visual appeal, clarity, and how fast it is to reach each compartment. Feel free to explore creatively across the 3 demos—treat the questionnaire as direction rather than rigid constraints, aiming for a warm, visually exciting, user-friendly, uncluttered app.
37. **How big should the first step be?**
    - [ ] Visual refresh only (colors, type, spacing, components) with the same structure
    - [ ] New navigation structure with a restyle
    - [x] Full redesign of every screen
    - [ ] Start with one main feature as a pilot: ______

---

## Part 4: Reference screenshots and Figma links

Add screenshots or Figma links of what you think the app should look like. If a file is a screenshot of today's app, say so. The model should treat these as direction for layout, hierarchy, mood and density, not as pixel-perfect specs, unless you mark a row "exact".

### General app layout and feel references

| File or link | What it shows | Take this from it | Ignore this |
| --- | --- | --- | --- |
| [FindPenguins](https://findpenguins.com/) | Travel tracking & trip-planning app and website with rich scenic map views, warm editorial landing page, and subtle secondary surfaces. | Closest overall feeling for WalkAround: vibrant, expressive color on the map and navigation paired with calm, warm/pastel surfaces across the rest of the app; engaging landing page flow; optional start-to-end animated trip path and scenic map feel (where feasible on MapLibre). | Social feed mechanics unrelated to WalkAround's features. |
| [TravelSafe - Travelling App (Community) – Figma](https://www.figma.com/design/AUvpQK3PnG1nwVGXgnnXVV/TravelSafe---Travelling-App--Community-?node-id=0-1&p=f&t=wbLUwIVjlq7ulHwi-0) | Full mobile travel app layout (Dashboard, Chats, Filters, Schedule/Booking, Saved, Profile, Onboarding). | General app layout and compartmentalization: clean light surface, 5-tab bottom bar, top greeting + avatar + notification/settings icon buttons, pill search bar with adjacent filter button, circular quick-destination chips, horizontal rounded photo cards with translucent bottom caption overlays, rounded category pills, clean chat list with unread dots, and uncluttered filter/settings screens. | Generic booking/payment screens, placeholder travel copy, and cool default blue palette (shift toward WalkAround's warm beach pastel direction). Keep WalkAround's map as home base and safety fast yet minimal. |
| [traver-ui-kit-screens.png](./docs/ui-reference/traver-ui-kit-screens.png) | Traver Travelling UI Kit overview (explore home, full-bleed place detail with photo gallery, search results, category/interest grid, booking calendar). | Card hierarchy, generous whitespace, warm light canvas, rounded photo cards with favorite heart and metadata badges, full-bleed destination detail sheet with gallery strip, 2x2 illustrated category/interest selection tiles, and clean range date picker (useful for Trip Planning, POI details, and Preferences). | Hotel/resort booking pricing flows and overly saturated pure-yellow blocks (soften into a cohesive warm beach pastel palette). |
| [traver-ui-kit-styleguide.png](./docs/ui-reference/traver-ui-kit-styleguide.png) | Traver UI Kit global style guide and reusable component sheet (typography scale using Urbanist, buttons, inputs, calendar, category cards). | Structured token/styleguide approach, clean typography hierarchy, rounded component variants, and consistent spacing rhythm. | Booking-specific widgets. |

### Landing page UI theme references

Combine the visual mood and hero composition from these three templates with [FindPenguins](https://findpenguins.com/) for the WalkAround landing page (on both web and mobile for signed-out / intro arrival):

| File or link | What it shows | Take this from it | Ignore this |
| --- | --- | --- | --- |
| [trip & travelling website (Community) – Figma](https://www.figma.com/design/qG7tUOKR1M5YHTa8QHeuV6/trip---travelling-website--Community-?node-id=3-88&t=D3VeqQb2v97aykk2-0) | "Alpine" full-bleed mountain hero landing page with frosted-glass top filter bar, search pill, bold white headline, and outline pill CTA. | Atmospheric full-bleed outdoor/mountain photography, translucent top navigation/filter bar over the hero, clean search pill, and calm adventurous outdoor tone. | Placeholder Lorem ipsum, social sidebar links, video play button, and agency dropdown items ("Couple", "Mountaineering"). |
| [Traveling website landing page UI template (Community) – Figma](https://www.figma.com/design/6xL43aiAJ5j2wnXPlw1U0q/Traveling-website-landing-page-UI-template--Community-?node-id=7-124&t=0XeztyeEfefcoeB4-0) | "Travelog" full-bleed scenic mountain hero featuring a lone traveler on a peak, minimal top nav + search pill + account icon, bold left-aligned display headline, pill CTA, and 3 frosted-glass highlight cards at the bottom. | Strongest match for WalkAround's "relaxed traveler" personality: scenic nature hero, transparent top header with search & account icon, bold left-aligned headline + subtitle + primary pill CTA, and the 3 bottom glassmorphic feature highlight cards (adapt to WalkAround's core pillars, e.g. Explore Map, Safe Navigation, Plan Trips). | "Pricing" / "Blog" nav links, "Book Now" label, and typos in placeholder copy. Ensure proper dark gradient scrims behind white text for WCAG contrast. |
| [Tourisum- Traveling Website Landing Page (Community) – Figma](https://www.figma.com/design/KK1MgeBLL4fHHHEkELAF22/Tourisum--Traveling-Website-Landing-Page--Community-?node-id=0-1&p=f&t=Z86k4IFhjF3ZP4gJ-0) | "World Tours" full-bleed landscape hero with clean top navigation bar, left editorial title + intro + CTA, and a right-aligned horizontal carousel of tall rounded destination cards with prev/next circular arrows. | Hero split composition (story/CTA on the left, interactive destination photo card carousel on the right) and crisp card framing with circular carousel arrows—great for showcasing featured destinations, routes, or events. | Travel-agency navigation links ("Honeymoon Deals", "Foreigner Tours", "Car Rentals") and Lorem/research placeholder copy. |

Suggested location for additional image files: `frontend/docs/ui-reference/`.

---

## Part 5: Team notes and ideas

Add your own ideas here with your name, so we can discuss them and promote the good ones into Part 3 or Part 1.

- *(name, date)*: *(idea)*

---

## Part 6: Prompt-writing tips for teammates

- Be specific: "the report button is thumb-reachable, bottom right, always visible" beats "make safety easier".
- Say what you want to **keep**, because the model otherwise redesigns everything.
- Change one variable per run (navigation model, mood or density) so you can see what caused the difference.
- If a result is close but off, quote the exact part you like and ask the model to build on it.
- Describing *feelings and tasks* works better than naming colors and pixels, so leave room for the model to propose.

---

## Part 7: Variant Log

| # | Date | Who | Model | What changed in the prompt or answers | Result and link | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | Baseline | | |
