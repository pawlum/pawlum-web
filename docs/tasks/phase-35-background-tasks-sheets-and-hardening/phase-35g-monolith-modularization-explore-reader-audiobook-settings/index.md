# Phase 35G: Monolith Modularization — Explore, Reader, Audiobook & Settings (`<= 400` Lines + Templates `<= 600`)

- **Status:** Completed (2027-01-02)
- **Target Version:** `v3.6.0` (shared pre-release hardening sweep — do **NOT** bump `package.json` / `package-lock.json`)
- **Branch:** `refactor/phase-35g-modularize-explore-reader-audiobook-settings` (from `develop`)
- **Recommended Model:** **Gemini 4 Neon (Medium)** for `35G.1`, `35G.2`, `35G.3` (`ExplorePage`, `AudiobookPlayerService`, large Settings templates); **Gemini Helium (High)** for `35G.4` & `35G.5` (Settings schemas, parsers, portability, sync & enrichment pure-util splits).
- **Recommended Codex Model:** **GPT-6.2 Sol (High)** for `35G.1`–`35G.5`. Verify state across Explore, Reader, Audiobook, and Settings, including portability and sync contracts.
- **Goal:** Decompose every remaining non-static `.ts` file `> 400` lines (`28` files) and every remaining `.html` template `> 600` lines (`4` files: `explore-page.html`, `settings-catalog-reading-section.html`, `cover-enrichment-section.html`, `settings-preferences-section.html`) across `explore`, `reader`, `audiobook`, and `settings` so the ENTIRE codebase reaches **0 non-static `.ts` files > 400 lines** and **0 `.html` templates > 600 lines**.

---

## Atomic Task Checklist

- [x] **[Task 35G.1](task-35g.1-explore-page-and-discovery-services-split.md)** — Split Explore Page & Discovery Stack (`9` `.ts` files + `explore-page.html` `843` lines → `<= 400` TS / `<= 450` HTML).
- [x] **[Task 35G.2](task-35g.2-reader-and-audiobook-monoliths-split.md)** — Split Reader & Audiobook Monoliths (`audiobook-player.service.ts` `804`, `reflowable-document-adapter.utils.ts`, `reader-persistence.service.ts`, `reader-page.ts`, `pdf-reader-viewport.ts` — `5` `.ts` files → `<= 400` lines).
- [x] **[Task 35G.3](task-35g.3-settings-templates-and-panels-split.md)** — Decompose Settings Large Panels & Templates (`settings-catalog-reading-section.{ts,html}` `592/1,039`, `cover-enrichment-section.html` `728`, `settings-preferences-section.html` `676`).
- [x] **[Task 35G.4](task-35g.4-settings-portability-and-health-split.md)** — Split Settings Portability, Backup, CSV, ZIP & Data Health (`backup.schema.ts`, `data-portability.service.ts`, `backup-merge.utils.ts`, `csv-external-presets.utils.ts`, `zip-archive.utils.ts`, `data-health.service.ts`, `data-health-analyzers.utils.ts` — `7` `.ts` files → `<= 400` lines).
- [x] **[Task 35G.5](task-35g.5-settings-enrichment-sync-ereader-converter-split.md)** — Split Settings Enrichment, Folder Sync, eReader Import & Converter (`koreader-parser.utils.ts`, `ereader-import.service.ts`, `cover-enrichment.service.ts`, `cover-enrichment-merge.utils.ts`, `local-folder-sync.service.ts`, `ebook-converter.service.ts` — `6` `.ts` files → `<= 400` lines).

---

## Non-Negotiable Invariants

- **Strict Security Parity:** Keep all `offlineMode()` checks, ZIP bounds (`MAX_ZIP_*`), CSV formula neutralization, AES-GCM AAD encryption, `foliate-sanitizer.utils.ts`, and `import * as z from 'zod'` intact.
- **Zero Settings Search / E2E Regressions:** Keep every `data-setting-id`, `data-testid`, `id`/`name`, and `SETTINGS_SEARCH_ENTRIES` anchor identical when extracting Settings subcomponents.
- **Hard Line Cap:** After `35G.5`, running our file-size radar (`find src -type f -name '*.ts' ! -name '*.spec.ts' ! -name '*.perf.ts' ! -name '*.i18n.ts' ! -name '*.data.ts' ! -name 'lucide-icons.ts'`) MUST report **0 files > 400 lines**!

## Closeout Verification

- All six Task 35G.5 targeted specs passed, along with `npm run verify:quiet` (type checks including both workers, lint, formatting, unit tests and production build).
- The TypeScript and template size checks returned zero files above the phase limits. The visible production build completed without warnings; the initial bundle measured `816.09 kB`.
- The shared release version remains `3.6.0`; Phase 35H is the remaining pre-release hardening gate.
