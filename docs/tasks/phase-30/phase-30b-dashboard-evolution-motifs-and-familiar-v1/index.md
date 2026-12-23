# Phase 30B: Dashboard Visual Evolution, Theme-Aware Motifs & Discreet Orange Cat Familiar v1

- **Status:** Completed (`v3.5.0` — shared across Phase 30A/30B/30C per user direction)
- **Target Version:** `v3.5.0` (shared across Phase 30A/30B/30C per user direction)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Goal:** Bring Pawlum's theme engine to life on the Dashboard (`/`) without duplicating layouts or compromising minimalist users: add a compact **Last 30 Days Activity Widget** (with cat-paw heatmap cells under `feline`), refine **Currently Reading** with subtle top-edge ears and a **yarn-ball & thread progress bar** under `feline`, introduce a bottom **Quick Discovery Shelf** (architectural minimalist shelf vs. warm feline shelf with offline TBR fallback), and debut the single, discreet **Orange Cat Reading Familiar v1** (collapsible/hideable corner companion reporting real daily reading stats, ready to anchor Phase 35's Reading Companion and Phase 36's Gamification).

---

## 1. Locked Design Decisions

1. **Same Structure, Theme-Driven Personality (Zero Gimmick Copy):**
   - Every Dashboard widget uses identical semantic copy across all themes (`editorial`, `minimal`, `feline`) via `I18nService`—never "meow-metrics" or playful copy overrides.
   - Theme-specific motifs activate strictly when `ThemeService.themePack() === 'feline'` (clean minimalist styling in `editorial` and `minimal`).
2. **Compact Last 30 Days Activity Widget (Dashboard `/`):**
   - Summarizes the rolling last 30 days: **pages read**, **total reading time**, and **completed books**, paired with a compact 28–35 day mini calendar grid.
   - **Visual rendering:** Crisp accent-opacity squares in `editorial`/`minimal`; **cat-paw micro-SVG cells** scaling across 5 intensity stops in `feline`.
3. **Currently Reading Hero Refinements:**
   - No large perched cat sitting on top of the card (avoiding duplicate cats on screen).
   - Under `feline`, add a subtle **top-edge cat-ear frame accent** matching the card border and transform the progress bar into a clean **thread + yarn-ball progress indicator** (with an optional subtle yarn-ball icon). Under `editorial`/`minimal`, render a crisp minimalist progress bar.
   - Strictly preserve `adaptiveCoverTint` neutral fallback and `reducedMotion` compliance.
4. **Quick Discovery Shelf (Bottom of Dashboard `/`):**
   - Horizontal book shelf surfacing 4–5 quick recommendations from cached `LocalRecommendationsProvider` (`/explore` engine) with a 1-click `+ Save` action (`BooksService`) and quick book preview.
   - **Offline & Empty Cache Safety:** Respects `appPreferences.offlineMode()`—never triggers unwanted network calls when offline; gracefully falls back to surfacing unread/pending TBR books from the user's own library ("Next up from your shelf") so the shelf is always useful.
   - **Theme Presentation:** Clean architectural hairline shelf in `editorial`/`minimal`; warm wood shelf with light, tasteful SVG bookend details (plant/tiny book, zero extra cats) in `feline`. Horizontal `scroll-snap` carousel on mobile (`320px+`).
   - Governed by `showDashboardDiscoveryShelf` preference in `/settings` (Rule 11).
5. **Single Discreet Orange Cat Reading Familiar v1 (`ReadingFamiliarComponent`):**
   - **One cat on screen, never four:** Positioned discreetly at the bottom-right corner on desktop (`>= 768px`, avoiding overlap with toasts and PWA update banners) and as a compact, non-colliding pill on mobile (`< 768px`, never covering `BottomNavComponent`). Automatically hidden inside `/reader/:id`.
   - **3 Visibility States + Settings Governance:**
     1. _Expanded Pill (`~220px` max):_ Small orange tabby cat SVG + 1 concise line of real reading telemetry (e.g., _"Hoy: 28 min · 32 págs."_ or _"Sin sesiones hoy todavía"_).
     2. _Minimized Avatar (`44×44px` circular button):_ Collapsed with 1 click so it never blocks UI.
     3. _Hidden (`showReadingFamiliar: false` in `/settings`):_ Completely removed from DOM. Defaults to **enabled in `feline`** (or user-controlled via explicit preference so pure minimalists on `editorial`/`minimal` are never interrupted unless they opt in).
   - **Subtle Data-Driven Idle States:** Sleeping (0 min logged today), reading/awake (active reading today), or playful yarn motion (daily goal met)—using gentle CSS keyframes that freeze completely under `reducedMotion`.
   - **No RPG Mechanics Yet:** Zero XP bars, energy meters, levels, or treat shops in Phase 30B (deferred cleanly to Phase 35 & Phase 36).

---

## 2. Atomic Tasks

- [x] **[Task 30B.1: Dashboard Last 30 Days Activity Widget & Feline Paw Heatmap Cells](task-30b.1-last-30-days-activity-widget-and-paw-cells.md)**
- [x] **[Task 30B.2: Currently Reading Hero — Subtle Ear Frame & Yarn-Ball Progress Bar](task-30b.2-currently-reading-hero-feline-ears-and-yarn-progress.md)**
- [x] **[Task 30B.3: Dashboard Quick Discovery Shelf (Theme-Aware & Offline-Safe)](task-30b.3-quick-discovery-shelf-and-offline-fallback.md)**
- [x] **[Task 30B.4: Discreet Orange Cat Reading Familiar v1 (Collapsible, Data-Driven & Settings-Governed)](task-30b.4-discreet-orange-cat-familiar-v1.md)**
- [x] **[Task 30B.5: Bilingual i18n Parity, Multi-Viewport E2E & `v3.5.0` Tier-2 Sync](task-30b.5-e2e-verification-and-tier2-sync.md)**

---

## 3. Recommended Model Routing

- **Tasks 30B.1, 30B.2, 30B.3:** `Gemini Helium (High)` (clean standalone Angular Signals widgets + CSS/SVG theme variants + unit specs).
- **Task 30B.4:** `Gemini 4 Neon (Medium)` (crafted vector orange cat idle states, z-index/collision ergonomics across desktop/mobile/toasts, and clean future-proof Familiar contract).
- **Task 30B.5:** `Gemini 4 Neon (Medium)` (Playwright E2E across all themes/viewports + Tier-2 doc sync).

---

## 4. Verification Gate

- Iterate per task with `npm run test:file -- <spec-path>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport Playwright E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
