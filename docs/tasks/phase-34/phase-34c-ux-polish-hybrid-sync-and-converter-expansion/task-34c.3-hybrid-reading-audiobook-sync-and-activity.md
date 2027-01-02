# Task 34C.3: Bidirectional Hybrid Reading ↔ Audiobook Sync & Activity Decimal Precision

> **Phase:** 34C (`v3.6.0` — no version bump)
> **Recommended Model:** Gemini Helium (High)

---

## Goal

Deliver a first-class, non-destructive bidirectional hybrid sync system between physical/eBook reading and audiobook listening:

1. Maintain **internal decimal precision** for accurate position mapping without cluttering the main UI with decimals.
2. When syncing into the audiobook, **preserve the previous audiobook position** and let the user choose between continuing where they were, jumping to the linked approximate position, or **reverting to the previous audiobook position** afterward.
3. Support **bidirectional sync back to physical/eBook pages** via a clear choice prompt, **never counting audiobook-derived pages as physical read pages** in reading logs or page statistics.
4. Record audiobook listening sessions in Activity with **duration** and **equivalent decimal `%` tramo** (and show equivalent decimal `%` tramo for page-reading sessions too).

---

## Target Files & Line Pointers

- `src/app/domain/books/models/book.model.ts` (`ReadingLog` optional fields)
- `src/app/domain/books/models/audiobook.model.ts` (`AudiobookSummary` rollback/sync fields)
- `src/app/domain/books/schemas/book.schema.ts` (`ReadingLogSchema` Zod v4 bounds)
- `src/app/domain/books/schemas/audiobook-summary.schema.ts`
- `src/app/core/models/audiobook-storage.model.ts` (`AudiobookMetadataRecord` rollback fields)
- `src/app/domain/books/utils/audiobook-sync.utils.ts` (precision mapping, bidirectional prompt detection, rollback helpers)
- `src/app/features/audiobook/models/audiobook-player.model.ts`
- `src/app/features/audiobook/services/audiobook-player.service.ts`
- `src/app/features/audiobook/services/audiobook-session-tracker.service.ts`
- `src/app/features/audiobook/pages/listen-page/listen-page.html` & `listen-page.ts`
- `src/app/features/audiobook/i18n/audiobook-player.i18n.ts` & `audiobook-player.en.i18n.ts`
- `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.html` & `book-detail-modal.ts`
- `src/app/features/dashboard/components/recent-activity-feed/recent-activity-feed.html` & `.ts`
- `src/app/shared/components/day-activity-modal/day-activity-modal.html` & `.ts`
- `src/app/shared/components/reading-sessions-history-modal/reading-sessions-history-modal.html` & `.ts`
- `src/app/core/i18n/domains/` (`es` & lazy `en` Activity/BookDetail strings)
- `src/app/features/settings/utils/data-portability-*.utils.ts` (verify JSON/`.ZIP` round-trip preservation)

---

## Requirements

### 1. Domain & Zod v4 Schema Extensions (100% Backwards-Compatible)

- **`ReadingLog` (`book.model.ts` & `book.schema.ts`):**
  - Add optional `source?: 'manual' | 'ebook' | 'audiobook'` (`z.enum(['manual', 'ebook', 'audiobook']).optional()`).
  - Add optional `progressPercentDelta?: number` (`z.number().min(0).max(100).optional()`), rounded to 2 decimal places (e.g. `4.25` for `+4.25%`).
  - Add optional `startFraction?: number` & `endFraction?: number` (`z.number().min(0).max(1).optional()`), rounded to 4 decimal places (`0.0001` = `0.01%` precision).
- **`AudiobookSummary` & `AudiobookMetadataRecord`:**
  - Add optional `previousPositionSeconds?: number` (`z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS).optional()`) and `previousPositionSavedAt?: string` (`z.string().max(64).optional()`) to store the pre-sync audiobook timestamp for safe rollback.
  - Add optional `progressFraction?: number` (`z.number().min(0).max(1).optional()`, 4 decimal places) for exact internal comparison without UI decimal clutter.

### 2. Bidirectional Hybrid Sync with Choice & Rollback (`audiobook-sync.utils.ts`)

- **Internal Decimal Precision:**
  - Compute exact `0..1` fractions rounded to 4 decimal places (`Math.round(fraction * 10_000) / 10_000`) for both audiobook (`positionSeconds / totalDurationSeconds`) and eBook/physical (`ebook.progressFraction` or `currentPage / totalPages`).
  - Main book cards, progress bars, and headers continue displaying clean integer percentages (`Math.round(fraction * 100)`), never cluttering the main UI with decimals.
- **Direction A: Physical / eBook → Audiobook (`/listen/:id`):**
  - When opening `/listen/:id` and `shouldOfferFormatSync(listeningFraction, otherFraction)` is true (`> 2%` delta, or configurable `0.01` = `1%` threshold):
    - Show a clear, accessible choice banner (`listen-format-sync-banner`) displaying both positions:
      - Current audiobook position (`HH:MM` / `XX%`) vs. linked book/eBook position (`YY%` / `~HH:MM`).
      - Two explicit actions: **"Ir al XX% (~HH:MM)"** (applies sync) and **"Seguir aquí (HH:MM)"** (dismisses prompt).
    - When applying sync, **save the pre-sync `currentGlobalSeconds()` into `previousPositionSeconds`** (persisted on `AudiobookMetadataRecord` + `Book.audiobook`) before seeking.
    - While `previousPositionSeconds` is set, display a compact, non-intrusive **"Volver a HH:MM"** (`listen-revert-sync-btn`) pill/banner action with dismiss (`×`) so the user can return to their exact previous audiobook timestamp at any time.
- **Direction B: Audiobook → Physical / eBook (`BookDetailModal` & `/listen/:id`):**
  - **CRITICAL INVARIANT:** Syncing audiobook progress onto `Book.currentPage` or `Book.ebook.progressFraction` MUST **NEVER** create a `ReadingLog` with `pagesRead > 0` and MUST **NEVER** inflate physical page totals, daily page averages, or annual page goals in `ReadingStatsService` / `AnalyticsService`.
  - When `BookDetailModal` opens for a book that has an attached audiobook whose listening fraction differs from the book's physical/eBook progress by `> 2%` (specifically ahead of physical/eBook, or diverged):
    - Show a clear hybrid-sync card/banner (`detail-hybrid-sync-banner`) explaining:
      - _"Tu audiolibro está al XX% (~pág. Y de Z). ¿Vincular progreso del libro a esta posición? Estas páginas no se sumarán como páginas leídas."_
      - Actions: **"Vincular posición (~pág. Y)"** (updates `Book.currentPage` and `Book.ebook.progressFraction` directly via `BooksService.update` with `skipUndo: false` so Undo works, creating **zero** page-reading logs) and **"Mantener pág. actual"** (dismisses for this position).
  - In `applyAudiobookProgressToBook`: when `appPreferences.audiobookSyncWithEbook()` is enabled, keep automatic sync strictly updating `Book.currentPage`/`Book.ebook.progressFraction` without ever creating a `ReadingLog` with `pagesRead > 0`; when disabled, never auto-overwrite `Book.currentPage` and instead rely on the explicit choice prompt in `BookDetailModal`.

### 3. Activity Logging with Duration & Decimal Percentage Tramo

- **`AudiobookSessionTrackerService`:**
  - Accept/track the audiobook position delta (`startSeconds` → `endSeconds` + `totalDurationSeconds`) during active playback.
  - When flushing to today's `audio-<bookId>-<date>` `ReadingLog`, set `source: 'audiobook'`, `pagesRead: 0`, accumulate `timeSpentMinutes`, and accumulate `progressPercentDelta` (computed from net forward audio seconds / `totalDurationSeconds * 100`, rounded to 2 decimal places, capped at `100`).
- **Manual / eBook `ReadingLog` Display:**
  - When a `ReadingLog` has `pagesRead > 0` and the book has `totalPages > 0`, compute its equivalent percentage tramo (`progressPercentDelta ?? round2((pagesRead / totalPages) * 100)`).
- **Activity UI (`RecentActivityFeed`, `DayActivityModal`, `ReadingSessionsHistoryModal`):**
  - For **audiobook sessions** (`log.source === 'audiobook'` or `log.id.startsWith('audio-')` with `pagesRead === 0`):
    - Render a distinct **Headphones** badge with listening duration (`XX min`) and, when `progressPercentDelta > 0`, the decimal percentage tramo (`+X.XX%`, localized decimal separator). Never display `+0 págs`.
  - For **page-reading sessions** (`pagesRead > 0`):
    - Display `+N págs`, duration if present, and a subtle decimal percentage pill (`+X.XX%`) when `totalPages > 0`.
- Verify `ReadingStatsService` and `AnalyticsService` continue counting audiobook sessions toward reading streaks and listening time while keeping `totalPagesRead` / `annualProgress.pagesRead` strictly counting real `pagesRead` only.

---

## Verification

- Unit tests for:
  - `audiobook-sync.utils.spec.ts` (decimal precision mapping, rollback position preservation, zero page-log inflation).
  - `audiobook-session-tracker.service.spec.ts` (`source: 'audiobook'`, `pagesRead: 0`, `progressPercentDelta` accumulation).
  - `audiobook-player.service.spec.ts` (apply sync saves `previousPositionSeconds`, revert restores it).
  - `day-activity-modal.spec.ts` & `recent-activity-feed.spec.ts` (audiobook duration + decimal `%` badge, page session decimal `%` pill).
- Run `npm run verify:quiet` and confirm initial bundle `<= 985 kB`.
- Update Task 34C.3 checkbox in `index.md` and commit semantically.
