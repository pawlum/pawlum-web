# Phase 31B: Mobile UX Fixes, Cover CORS Resilience, Folder Sync Mobile Clarity & Completion Rating Reminders

- **Status:** Planned (Ready for implementation)
- **Version Target:** `3.5.2` (bump `package.json` + `package-lock.json` via `npm version patch --no-git-tag-version` in Task 31B.5)
- **Branch:** `feat/phase-31b-mobile-ux-covers-and-rating-reminders` (from `develop`)
- **Goal:** Ship a focused mobile & UX patch release (`v3.5.2`) fixing six real-world mobile issues discovered in PWA usage: isolate card stacking contexts so `ExploreSagaCard` badges never paint over `<app-reading-familiar>` or `<app-top-header>`, align `BookEditModal`'s linked eBook card to symmetric mobile ergonomics, prevent automatic virtual keyboard pop-ups on touch devices in book/session modals, preserve CORS-blocked remote covers (Apple Books / Google Books) across Explore quick-add and Cover Enrichment / Visual Assistant, clarify Local Folder Sync mobile/browser limitations with a native `Web Share API` `.ZIP` share fallback, and introduce a gentle completion rating prompt with configurable delayed reminders.

---

## Locked Design Decisions (Post-`/grill-me`)

1. **Card Stacking Context Isolation (`z-index`):**
   - Add `isolate` to `ExploreSagaCard`'s cover container so internal cover layers (`z-10/z-20/z-30`) and corner pills (`"Porque te gusta…"` / `"N libros"`, `z-40`) never escape into the global stacking context above `<app-reading-familiar>` (`z-30`) or `<app-top-header>` (`z-30`).
   - Audit and isolate card cover containers across `/explore` (`ExploreBookCard`), `/series` (`SagaBentoCard`), and `/books` (`BookGridCard`) as a permanent anti-regression measure.
2. **Book Edit Modal eBook Symmetry:**
   - Refactor `BookEditModal`'s linked eBook card (`book-edit-modal.html`) to match `BookDetailModal`'s stacked info row + `grid grid-cols-2 gap-2` full-width `min-h-[44px]` action bar (`Replace` / `Remove`), guaranteeing zero awkward wraps down to `320px`.
3. **Touch-Safe Modal Focus (No Unsolicited Mobile Keyboard):**
   - Add a shared `@core/utils/device-input.utils.ts` helper (`shouldAutofocusTextInput()`) checking `(pointer: coarse)` / `(hover: none)` (with safe SSR/jsdom fallback).
   - Guard initial text-input autofocus in `BookCreateModal`, `BookEditModal`, and `ReadingLogEditor` so mobile/touch users do not get an automatic virtual keyboard on modal open, while desktop keyboard users keep immediate title/pages focus.
4. **CORS-Resilient Remote Cover Fallback:**
   - When `ImageOptimizerService.optimizeRemoteUrl()` cannot fetch a remote cover because the provider CDN (e.g. Apple Books `mzstatic.com` or Google Books `books.google.com/books/content`) blocks CORS:
     - First try a CORS-friendly alternative if metadata enrichment provides one (e.g. Open Library `covers.openlibrary.org`).
     - Otherwise preserve/apply the safe `https://` URL (already permitted by `isSafeCoverUrl` and runtime-cached by `ngsw-config.json` `explore-remote-covers`) instead of dropping the cover or silently failing.
   - Apply this consistently across `ExploreBookPreviewModal.onQuickAdd()`, `ExploreBackgroundEnrichmentService`, `CoverEnrichmentService` (`cover-enrichment-merge.utils.ts`), and the Visual Cover Assistant (`cover-visual-assistant.utils.ts`), with clear user feedback if a cover truly fails to apply.
5. **Local Folder Sync Mobile Clarity & `Web Share API` Fallback:**
   - Differentiate mobile/touch environments (where **no** Android or iOS browser — including Brave/Chrome mobile — implements `window.showDirectoryPicker()`) from unsupported desktop browsers (Firefox/Safari) with accurate bilingual `es`/`en` copy in `<app-local-folder-sync-panel>`.
   - Alongside **"Download .ZIP backup now"**, expose a symmetric **"Share .ZIP backup"** action when `canShareFileType('application/zip', 'pawlum-backup.zip')` is available so mobile users can send backups directly to Drive, Files, Nextcloud, or Syncthing.
6. **Completion Rating Prompt & Configurable Delayed Reminders:**
   - Add `ratingReminderInterval: 'off' | '1d' | '3d' | '7d'` (default `'1d'`) to `AppPreferences` + Zod schema + `/settings?tab=catalog` + `SETTINGS_SEARCH_ENTRIES_CORE` (`es`/`en` parity).
   - When a book transitions to `status === 'completed'` without a `rating` (from user-initiated completion flows, never bulk import/restore/undo), open a lightweight `@defer` `<app-book-rating-prompt-modal>` offering:
     - `1–5` star selector (`>= 44x44px` touch targets, keyboard & reduced-motion compliant) + **Save rating**,
     - **Remind me later** (schedules a persisted reminder for `now + ratingReminderInterval`),
     - **Don't ask for this book** (dismisses permanently for that book ID).
   - Persist reminder entries locally (Zod-validated, cleared on `factoryResetAllData()`, auto-pruned when the book is rated, deleted, or no longer `completed`) and surface a discreet due-reminder toast/banner on app startup/idle with **Rate now** / **Later** / **Dismiss**.

---

## Atomic Tasks

- [x] **[Task 31B.1 — Card `z-index` Isolation, `BookEditModal` eBook Symmetry & Touch-Safe Modal Autofocus](./task-31b.1-card-z-index-isolation-edit-ebook-and-mobile-autofocus.md)**
- [x] **[Task 31B.2 — CORS-Resilient Cover Download & Fallback Across Explore, Background Hydration & Cover Enrichment](./task-31b.2-cors-resilient-cover-download-and-fallback.md)**
- [x] **[Task 31B.3 — Local Folder Sync Mobile/Desktop Copy Clarity & `Web Share API` `.ZIP` Fallback](./task-31b.3-local-folder-sync-mobile-clarity-and-web-share.md)**
- [ ] **[Task 31B.4 — Book Completion Rating Prompt Modal, Delayed Reminder Scheduler & `/settings` Governance](./task-31b.4-completion-rating-prompt-and-reminders.md)**
- [ ] **[Task 31B.5 — Multi-Viewport Playwright E2E Suite, `v3.5.2` Version Bump & Tier-2 Doc Sync](./task-31b.5-e2e-verification-and-v352-release-sync.md)**
