# Task 35E.4 — Decompose `SagaDetailModal` (`730` TS / `1,236` HTML)

## Objective

Break down `SagaDetailModalComponent` (`730` lines TS, `1,236` lines HTML — the single largest template in the codebase) into focused, `OnPush` child subcomponents and pure helper utilities so every `.ts` file is `<= 400` lines and every `.html` template is `<= 450` lines, preserving 100% of Phase 32 showcase visuals, Phase 35C side-drawer animations, keyboard/focus a11y, and `data-testid` selectors.

---

## Target Files & Exact Decomposition Plan

- **Refactored Host Shell:**
  - `src/app/features/series/components/saga-detail-modal/saga-detail-modal.ts` (`730` → `<= 360` lines)
  - `src/app/features/series/components/saga-detail-modal/saga-detail-modal.html` (`1,236` → `<= 320` lines)
- **New Pure Utils:**
  - `src/app/features/series/components/saga-detail-modal/saga-detail-modal.utils.ts` (`<= 240` lines — volume card slot construction, missing-volume ghost slot interleaving, metadata lookup diff merging, bulk-linker candidate filtering)
- **New Focused Subcomponents (all standalone `OnPush`, under `src/app/features/series/components/saga-detail-modal/sections/`):**
  1. `saga-detail-hero/` (`saga-detail-hero.{ts,html}` — atmospheric hero banner, subtle `feline-hero-ears`, cover fallback, KPI strip, status/discontinue controls, primary Continue CTA, description/metadata lookup preview)
  2. `saga-detail-volumes/` (`saga-detail-volumes.{ts,html}` — large `aspect-[2/3]` volume cards, integrated ghost missing-volume cards, toggleable **Organize** mode inline volume-number editor & unlink actions)
  3. `saga-detail-bulk-linker/` (`saga-detail-bulk-linker.{ts,html}` — `@defer`-compatible bulk book linker panel with search, mini cover thumbnails, and multi-select checkboxes)
  4. `saga-detail-metadata-panel/` (`saga-detail-metadata-panel.{ts,html}` — collapsible metadata editor: custom cover, expected total volumes, publication status, Wikidata/Open Library online lookup trigger & preview)

---

## Implementation Notes

- Keep ALL existing `data-testid` attributes, ARIA labels, `id`/`name` form attributes, and CSS classes (`sheet-backdrop`, `sheet-drawer-right`, `sheet-drawer-left`, `feline-hero-ears`, `--book-tint`, `data-book-tint-active`) 100% unchanged so every existing Playwright E2E spec (`phase-32-*`, `phase-35c-*`, `series-flow.spec.ts`) passes with zero regressions.
- Use `input()` and `output()` signals cleanly between `SagaDetailModalComponent` and its child sections.
- Wrap the optional Bulk Linker and Metadata Editor panels in `@defer` when toggled open if beneficial without breaking immediate E2E DOM expectations.

---

## Verification

- Verify `saga-detail-modal.ts` and every new `.ts` file `<= 400` lines; every `.html` file `<= 450` lines.
- Run `npm run test:file -- src/app/features/series/` + `npm run verify:quiet`.
- Run Playwright specs `phase-32-saga-showcase-and-detail-modal.spec.ts` and `phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`.
