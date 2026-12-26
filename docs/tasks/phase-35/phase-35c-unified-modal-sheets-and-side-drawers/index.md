# Phase 35C: Unified Bottom-Sheet & Side-Drawer Modal System

- **Status:** Completed
- **Target Version:** `v3.6.0` (shared release — do **NOT** bump `package.json` / `package-lock.json`)
- **Branch:** `feat/phase-35c-unified-modal-sheets-and-side-drawers` (from `develop`)
- **Scope:** Standardize all 26 non-system modals across Pawlum using a single GPU-composited CSS sheet/drawer system and `SheetPresentationService`:
  - **22 Small & Medium Modals → Bottom Sheet** (anchored to viewport bottom on both mobile and desktop with GPU `translate3d` slide-up + `backdrop-blur-xs`, matching `ebook-converter-modal`).
  - **4 Large Modals (`BookDetailModal`, `BookCreateModal`, `BookEditModal`, `SagaDetailModal`) → Edge-Anchored Side Drawer** on desktop (`md+`, full `h-dvh`, opposite lateral dock by default with `/settings?tab=general` override `auto | right | left`) and **tall Bottom Sheet (`max-h-[94dvh]`)** on mobile (`< 768px`).
  - **3 System Overlays (`ConfirmDialog`, `DangerZone` factory reset, `CommandPalette`) → Preserved** centered / Spotlight behavior.

---

## Atomic Task Checklist

- [x] **[Task 35C.1](task-35c.1-sheet-engine-service-and-settings.md)** — Shared CSS Sheet/Drawer Engine (`src/styles/sheets.css`), `SheetPresentationService`, `modalDrawerSide` Zod v4 preference, `/settings?tab=general` control, `SETTINGS_SEARCH_ENTRIES_CORE`, `es`/lazy `en` i18n, and unit specs.
- [x] **[Task 35C.2](task-35c.2-large-modals-side-drawers.md)** — Migrate the 4 large modals (`BookDetailModal`, `BookCreateModal`, `BookEditModal`, `SagaDetailModal`) to edge-anchored Side Drawers (`md+`) / tall Bottom Sheets (`< md`).
- [x] **[Task 35C.3](task-35c.3-small-medium-modals-bottom-sheets.md)** — Migrate all 22 small & medium modals (including deduplicating `ebook-converter-modal.css`) to the shared Bottom-Sheet classes.
- [x] **[Task 35C.4](task-35c.4-e2e-and-verification.md)** — Multi-viewport Playwright E2E suite (`tests/e2e/phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`), legacy E2E regression check, and final `npm run verify:quiet`.

---

## Guardrails & Verification

- **Reduced Motion (`AGENTS.md` Rule 11):** Every `.sheet-*` animation/transform MUST be disabled under both `@media (prefers-reduced-motion: reduce)` and `html[data-reduced-motion='reduce']`.
- **GPU & Tailwind v4:** Only `transform` (`translate3d`) and `opacity` keyframes. Never `transition-all`, never `ngClass`/`ngStyle`.
- **Mobile & A11y (`AGENTS.md` Rule 7):** Zero horizontal overflow down to `320px–412px`, `>= 44×44px` touch targets, `100dvh` / `env(safe-area-inset-bottom)` safety, `role="dialog"` + `aria-modal="true"` preserved on every modal, and `shouldAutofocusTextInput()` preserved on form modals.
- **Version Lock:** Keep `package.json` and `package-lock.json` at `3.6.0`.
