# Task 30B.4: Discreet Orange Cat Reading Familiar v1 (Collapsible, Data-Driven & Settings-Governed)

## Objective

Implement v1 of Pawlum's **single discreet Reading Familiar** (`ReadingFamiliarComponent`)—an original, tastefully illustrated **orange tabby cat** in the bottom-right corner on desktop (and compact non-overlapping pill on mobile) that displays concise, real daily reading telemetry (minutes/pages read today or gentle prompt), supports instant collapse/minimize and full `/settings` opt-out, freezes completely under `reducedMotion`, and establishes the clean architectural hook for Phase 35 (`Codex` / Reading Companion) and Phase 36 (collectible companions).

---

## Target Files & Line Pointers

- `src/app/core/models/reading-familiar.model.ts` (new) — Forward-compatible data contract: `FamiliarSpeciesId = 'orange-cat'` (extensible later to `'dog' | 'owl' | 'siamese-cat' | ...`), `FamiliarMoodState = 'sleeping' | 'reading' | 'celebrating'`, `FamiliarVisibilityMode = 'auto' | 'always' | 'hidden'`, and `ReadingFamiliarSnapshot` (today's pages, minutes, active book title, streak days).
- `src/app/shared/components/reading-familiar/reading-familiar.ts` (new), `reading-familiar.html` (new), `reading-familiar.css` (new), `reading-familiar.spec.ts` (new) — Standalone `OnPush` component rendering the compact orange cat SVG with 3 subtle idle states (`sleeping` when 0 activity today, `reading` when logged activity today, `celebrating`/yarn-play when daily pace/session milestone is reached), a 1-line real status message, and an accessible collapse (`minimize`) / expand button.
- `src/app/app.ts` (`L1-L203`) & `src/app/app.html` (`L1-L141`) — Mount `<app-reading-familiar>` via `@defer` outside `/reader/:id` when effective visibility is enabled, passing reactive daily reading snapshot from `ReadingLogService` / `BooksService` and coordinating bottom offset when `pwaLifecycle.isUpdateAvailable()` or `uiState.toastMessage()` is visible so overlays never collide.
- `src/app/core/models/app-preferences.model.ts`, `src/app/core/schemas/app-preferences.schema.ts`, `src/app/core/services/app-preferences.service.ts` — Add:
  - `readingFamiliarMode: 'auto' | 'always' | 'hidden'` (default `'auto'` → visible automatically when `themePack === 'feline'`, hidden by default on `editorial` and `minimal` unless user explicitly chooses `'always'`).
  - `readingFamiliarCollapsed: boolean` (default `false`, persisted so minimizing the cat stays minimized across reloads).
- `src/app/features/settings/components/settings-preferences-section/`, `settings-search-entries-core.ts`, & `src/app/core/i18n/domains/` — Expose the **"Reading companion mascot"** (`Automático (solo tema Felino)` / `Siempre visible` / `Oculto`) setting in `/settings` (Rule 11), bilingual `es`/`en` strings, and instant search entry.

---

## Implementation Requirements

1. **Strict Non-Intrusion & Zero Collision Ergonomics:**
   - **Never render inside `/reader/:id`.**
   - **Desktop (`>= 768px`):** Fixed bottom-right (`right-5`, offset cleanly above bottom dock when `dockPosition === 'bottom'`, `z-30` below modals `z-50`/`z-[70]`). Compact max width (`~240px` expanded, `44×44px` circular avatar when minimized).
   - **Mobile (`< 768px`):** Render **minimized by default** as a compact `44×44px` floating chip positioned cleanly above `BottomNavComponent` (or hidden when a modal/toast is open) that expands into a dismissible popover card on tap—never blocking navigation or catalog scrolling at `320px–375px`.
2. **Authentic Copy & Calm Motion (Rule 11):**
   - Messages report **real data only** (e.g., `"Hoy: 24 min · 30 págs."`, `"Continuando: El gato que amaba los libros"`, `"¿Leemos unas páginas hoy?"`)—zero fake XP, levels, energy bars, or "miau" spam.
   - Subtle idle CSS animation (gentle breathing/ear twitch/sleeping `z` drift) MUST be completely disabled under both `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
3. **Future-Ready Hook (Phase 35 & 36):**
   - Structure `ReadingFamiliarComponent` with an extensible action slot/output so Phase 35 can wire clicking the Familiar directly into the active book's `Codex` panel and Phase 36 can swap `FamiliarSpeciesId` without refactoring shell mounting.
4. **Tests:**
   - Unit/component tests in `reading-familiar.spec.ts` verifying `'auto'` visibility (shown in `feline`, hidden in `editorial`/`minimal`), `'always'` and `'hidden'` overrides, collapse/expand persistence, mood state transitions (`sleeping` → `reading` → `celebrating`), hidden state on `/reader/:id`, and `aria-expanded` / keyboard accessibility.

---

## Acceptance Criteria

- Pure minimalists on `editorial`/`minimal` see zero mascot by default (`auto` mode), while `feline` users (or anyone choosing `always`) get a single discreet, collapsible orange cat reporting real daily reading progress with zero UI collisions or distractions.
- `npm run test:file -- src/app/shared/components/reading-familiar/reading-familiar.spec.ts` and `npm run verify:fast:quiet` pass.
