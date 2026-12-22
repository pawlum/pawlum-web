# Task 29D.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.2` Tier-2 Sync

## Objective

Complete full Spanish (`es`) and lazy English (`en`) i18n parity for all Phase 29D additions, add comprehensive unit/component and multi-viewport Playwright E2E coverage (`320px`, `375px`, `1280px`, `1920px`), bump the package version to `3.4.2`, and perform the mandatory Tier-2 documentation sync.

---

## Target Files & Line Pointers

- **i18n Parity (`es` + lazy `*.en.i18n.ts`):**
  - `src/app/core/i18n/domains/settings*.i18n.ts` & `*.en.i18n.ts`: Content Width (`Estándar` / `Amplio` / `Fluido` ↔ `Standard` / `Wide` / `Fluid`) labels, descriptions, and search keywords.
  - `src/app/core/i18n/domains/explore.i18n.ts` & `explore.en.i18n.ts`: Short `reasonAuthor`, author book-count aria labels, authors expand/collapse copy.
  - `src/app/core/i18n/domains/books/books-catalog.i18n.ts` & `books-catalog.en.i18n.ts`: Root genres / Subgenres headings, `"Agrupados"` / `"Todas las etiquetas"` (`"Grouped"` / `"All tags"`) toggle.
- **Playwright E2E Suite:**
  - `tests/e2e/phase-29d-wide-layout-explore-and-genres.spec.ts`:
    - Verify `contentWidth` setting (`standard` → `wide` → `fluid`) updates `--page-max-width` and persists across reload with zero horizontal overflow at `320px`, `375px`, `1280px`, and `1920px`.
    - Verify `/explore` desktop **"Tus autores"** renders without horizontal scrollbar, displays library book counts, expands/collapses via `"Ver todos"` / `"Mostrar menos"`, and prefetches mocked author avatars automatically while honoring `offlineMode()`.
    - Verify **"Para ti"** book cards show `"Por leer"` without repeating the author's name.
    - Verify `/books` Advanced Filters show unified Root Genres first (merging `"Sci-Fi"`, `"Science Fiction"`, `"Space Opera"` under `"Ciencia ficción"`), reveal concrete Subgenres on selection, and match `/stats` Genre Distribution + Drill-Down counts.
- **Version Bump & Tier-2 Sync (AGENTS.md Rule 3 & Rule 10):**
  - `package.json` & `package-lock.json`: `npm version patch --no-git-tag-version` (`3.4.1` → `3.4.2`).
  - `docs/tasks/phase-29/phase-29d-wide-desktop-explore-polish-and-genre-taxonomy/index.md`: Mark all tasks `[x]` and status `Completed (v3.4.2)`.
  - `docs/TASKS.md` & `docs/ROADMAP.md`: Move Phase 29D to `Completed Phases`, prune from `ROADMAP.md`.
  - `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, `README.es.md`: Sync new `genre-taxonomy.utils.ts`, `--page-max-width` / `contentWidth` token & setting, and Phase 29D highlights.

---

## Acceptance Criteria

1. `npm run verify:quiet` passes 100% (`check` + `lint` + `format` + `test` + `build`) with zero initial bundle budget regressions.
2. `npm run test:e2e` passes 100% including `phase-29d-wide-layout-explore-and-genres.spec.ts`.
3. `package.json` and `package-lock.json` report `3.4.2` and `/about` displays `v3.4.2`.
4. All Tier-2 documentation files are synced and strictly in English (except `README.es.md`).
