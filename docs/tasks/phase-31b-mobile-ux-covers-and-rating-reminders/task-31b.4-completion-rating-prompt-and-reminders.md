# Task 31B.4 — Book Completion Rating Prompt Modal, Delayed Reminder Scheduler & `/settings` Governance

## Objective

Help readers capture book ratings effortlessly right after finishing a book — or later when they have had time to reflect:

1. Add a `/settings?tab=catalog` preference (`ratingReminderInterval: 'off' | '1d' | '3d' | '7d'`, default `'1d'`) persisted via `AppPreferencesService` + Zod v4 and registered in `SETTINGS_SEARCH_ENTRIES_CORE`.
2. When a user marks a book as `completed` and `book.rating == null`, open a lightweight `@defer` `<app-book-rating-prompt-modal>` allowing them to:
   - Rate the book (`1–5` stars) and save immediately,
   - Choose **"Remind me later"** (schedules a reminder for `now + ratingReminderInterval`), or
   - Choose **"Don't ask for this book"** (permanently suppresses reminders for that book ID).
3. On app startup/idle, surface a discreet due-reminder toast/banner when a snoozed unrated completed book becomes due, with **Rate now**, **Later**, and **Dismiss** actions.

---

## Target Files & Line Pointers

- `src/app/core/models/app-preferences.model.ts` (`L100-L170`):
  - Add `export type RatingReminderInterval = 'off' | '1d' | '3d' | '7d';`
  - Add `ratingReminderInterval: RatingReminderInterval` to `AppPreferences` with default `'1d'` in `DEFAULT_APP_PREFERENCES`.
- `src/app/core/schemas/app-preferences.schema.ts` (`L205-L260`):
  - Add `RatingReminderIntervalSchema = z.enum(['off', '1d', '3d', '7d'])` and bind with `.catch(DEFAULT_APP_PREFERENCES.ratingReminderInterval)`.
- `src/app/core/services/app-preferences.service.ts` (`L75-L120`, `L200-L220`):
  - Expose `readonly ratingReminderInterval = computed(...)` and `setRatingReminderInterval(interval: RatingReminderInterval): void`.
- **New:** `src/app/domain/books/services/rating-reminder.service.ts` + `rating-reminder.service.spec.ts` (plus pure utils `src/app/domain/books/utils/rating-reminder.utils.ts`):
  - Zod-validated local storage persistence (`'pawlum_rating_reminders'`, bounded array of `{ bookId, remindAtIso, dismissed }`, max 500 entries).
  - Pure interval helper (`ratingReminderIntervalToMs(interval)`): `'1d' → 86_400_000`, `'3d' → 259_200_000`, `'7d' → 604_800_000`.
  - Signals:
    - `activePromptBookId = signal<string | null>(null)` (controls `@defer` `<app-book-rating-prompt-modal>` in `app.html`).
    - `dueReminderBook = computed<Book | null>(...)` (finds the earliest due, non-dismissed, still-`completed`, still-unrated book when `ratingReminderInterval() !== 'off'`).
  - Methods:
    - `notifyBookCompleted(book: Book, previousStatus?: BookStatus): void` — opens immediate prompt only when `book.status === 'completed'`, `previousStatus !== 'completed'`, `book.rating == null`, not dismissed, and `ratingReminderInterval() !== 'off'`.
    - `openPrompt(bookId: string): void` / `closePrompt(): void`
    - `scheduleLater(bookId: string, nowMs?: number): void`
    - `dismissBook(bookId: string): void`
    - `clearForBook(bookId: string): void`
    - `clearAll(): void` (called from `executeFactoryReset()` in `src/app/features/settings/utils/data-portability-reset.utils.ts`).
  - Reactive cleanup effect: automatically prune entries for books that were deleted, rated (`rating != null`), or moved out of `completed`.
- **New:** `src/app/features/books/components/modals/book-rating-prompt-modal/book-rating-prompt-modal.{ts,html,spec.ts}`:
  - Standalone `OnPush`, ref-counted `UiStateService` scroll-lock, `host` Escape handler, `>= 44x44px` star buttons (`1–5`, supporting quick click/keyboard selection), symmetric footer buttons (**Save rating**, **Remind me later**, **Don't ask again**), strict `reduced-motion` compliance.
  - Displays book cover (`ResolveCoverPipe`), title, and author.
- `src/app/app.html` (`L45-L95`) & `src/app/app.ts`:
  - Mount `@defer (when ratingReminder.activePromptBookId() !== null)` `<app-book-rating-prompt-modal />`.
  - On idle startup (when not on `/reader/:id` and no modal is open), if `ratingReminder.dueReminderBook()` exists, trigger a discreet `UiStateService.showToast()` (or non-blocking banner) with **"Rate now"** action opening the modal and auto-snoozing if dismissed/ignored for the session.
- **Completion trigger wiring** (user-initiated transitions only — never bulk import/restore/undo):
  - `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.ts` (`save()`)
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.ts` (quick status → `completed` / reading log completion)
  - `src/app/features/books/components/modals/reading-log-editor/reading-log-editor.ts` (when session reaches `totalPages` and marks book `completed`)
  - `src/app/features/reader/pages/reader-page/reader-page.ts` (when exiting/completing book at 100% progress)
- **Settings UI & Search Governance:**
  - `src/app/features/settings/components/catalog-preferences-panel/` (or `settings-catalog` panel): add `<app-ui-select>` for **Completion rating reminder** (`Off / 1 day / 3 days / 7 days`).
  - `src/app/features/settings/models/settings-search-entries-core.data.ts`: register bilingual keywords (`valoración`, `recordatorio`, `rating`, `reminder`, `completar`).
  - `src/app/core/i18n/domains/books/` & `src/app/core/i18n/domains/settings/`: full `es` & `en` parity.

---

## Requirements & Guardrails

- Strictly obey **Rule 11 (Settings & Reduced-Motion Governance)**: persisted via `AppPreferencesService` + Zod, exposed in `/settings?tab=catalog`, indexed in `SETTINGS_SEARCH_ENTRIES`, `es`/`en` translated, and honoring `html[data-reduced-motion='reduce']` + `@media (prefers-reduced-motion: reduce)`.
- Never trigger the rating prompt during JSON/CSV/`.ZIP` backup restore, Goodreads/StoryGraph/Calibre import, eReader import, or Undo/Redo operations.
- Clear `'pawlum_rating_reminders'` inside `executeFactoryReset()`.
- Never use `any` or `// TODO`; validate stored reminders with `import * as z from 'zod'`.

---

## Verification

- `npm run test:file -- src/app/domain/books/services/rating-reminder.service.spec.ts`
- `npm run test:file -- src/app/features/books/components/modals/book-rating-prompt-modal/book-rating-prompt-modal.spec.ts`
- `npm run test:file -- src/app/core/services/app-preferences.service.spec.ts`
- `npm run verify:fast:quiet`
