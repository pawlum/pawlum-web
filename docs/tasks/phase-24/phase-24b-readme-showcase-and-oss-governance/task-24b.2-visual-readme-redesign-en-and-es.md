# Task 24B.2: Visual-First `README.md` & `README.es.md` Showcase Redesign

- **Phase:** 24B — Visual README Showcase & Open-Source Contributions / Issues System
- **Status:** Pending
- **Recommended Model:** Gemini 4 Hydrogen (Medium) — Markdown visual layout + bilingual `en`/`es` parity

---

## Objective

Redesign `README.md` (English) and `README.es.md` (Spanish) from dense walls of text into a modern, scannable, visual-first Open-Source showcase with a prominent **Live Demo** CTA, adaptive Light/Dark hero `<picture>`, curated screenshot gallery, concise highlights, and collapsible technical sections.

---

## Scope & Implementation Details

### 1. Visual-First Layout Structure (`README.md` & `README.es.md`)

Both files MUST maintain strict structural and visual parity (with `README.es.md` translated naturally into Spanish, sharing the English screenshots from `docs/assets/screenshots/`):

1. **Centered Editorial Header (`<div align="center">`):**
   - Brand logo (`public/icons/icon-192x192.png` or `public/favicon.svg` at `72px` width with descriptive `alt`).
   - Title (`BookStack`) + crisp 1-sentence value proposition (_Private, Local-First reading tracker, eBook reader, and analytics studio_).
   - Language switcher link (`English | Leer en Español`).
   - **Prominent Live Demo CTA** (`https://aitorgallegocr21.github.io/bookstack/`) styled clearly above the fold (e.g., high-contrast Shields.io CTA badge or prominent bold link right under the subtitle).
   - Clean row of flat badges: CI workflow status (`ci.yml`), Angular 22+, Tailwind CSS v4, TypeScript, Local-First / Offline PWA, MIT License.
2. **Adaptive Light/Dark Hero Preview (`<picture>`):**
   - Use GitHub's native `<picture>` color-scheme syntax:
     ```html
     <picture>
       <source
         media="(prefers-color-scheme: dark)"
         srcset="docs/assets/screenshots/dashboard-dark.png"
       />
       <source
         media="(prefers-color-scheme: light)"
         srcset="docs/assets/screenshots/dashboard-light.png"
       />
       <img
         alt="BookStack Dashboard"
         src="docs/assets/screenshots/dashboard-light.png"
         width="100%"
       />
     </picture>
     ```
3. **Key Highlights (Concise & Scannable):**
   - Replace the 16 dense bullet paragraphs with a clean 2-column feature matrix or 6–8 punchy, high-signal bullets covering:
     - **100% Local-First & Private PWA** (IndexedDB v6, Offline Mode, AES-GCM encrypted `.ZIP` backups, zero tracking)
     - **Interactive Dashboard & Multi-Format Library** (Physical, eBook, Audiobook simultaneous ownership, 3 catalog views, Sagas/Series)
     - **Integrated Distraction-Free eBook Reader** (`.EPUB`, `.MOBI`, `.AZW3`, `.FB2`, `.CBZ`, dual progress sync, automatic session logging)
     - **Modular Analytics Studio (`/stats`)** (16 customizable Bento widgets, 365-day heatmap, drill-downs, PNG Reading Cards)
     - **Native ISBN Barcode Scanner & 5-Source Metadata** (Hardware `BarcodeDetector` + local ZXing-WASM, progressive streaming search)
     - **Warm Editorial Design System** (4-edge dockable desktop shell, mobile floating dock, 5 WCAG AA accents, adaptive cover tinting, `es`/`en` i18n)
4. **Visual Showcase Gallery:**
   - Clean 2×2 HTML table (or compact responsive grid) displaying:
     - Catalog (`docs/assets/screenshots/catalog-desktop.png`)
     - Analytics Studio (`docs/assets/screenshots/analytics-desktop.png`)
     - Integrated eBook Reader (`docs/assets/screenshots/reader-desktop.png`)
     - Mobile Experience (`docs/assets/screenshots/mobile-showcase.png`)
5. **Quick Start & Collapsible Technical Details (`<details>`):**
   - Short 4-line `Quick Start` (`git clone`, `npm install`, `npm run dev`).
   - Collapsible `<details>` blocks for:
     - **Tech Stack & Architecture** (Angular 22+, Signals, Tailwind v4, Zod, IndexedDB v6, Foliate-js, Web Workers, Vitest, Playwright).
     - **Quality & Verification Commands** (full table including `verify:quiet`, `test:e2e`, `screenshots:readme`).
     - **Branching & Engineering Documentation** (`main` vs `develop`, links to `AGENTS.md`, `CONTEXT.md`, `docs/TASKS.md`, `docs/ROADMAP.md`, `docs/DESIGN_SYSTEM.md`).
6. **Contributing, Community & License:**
   - Welcoming 3-line section linking to [`CONTRIBUTING.md`](../../../../CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](../../../../CODE_OF_CONDUCT.md), [`SECURITY.md`](../../../../SECURITY.md), [GitHub Issues](https://github.com/aitorgallegocr21/bookstack/issues/new/choose), [GitHub Discussions](https://github.com/aitorgallegocr21/bookstack/discussions), and [`LICENSE`](../../../../LICENSE).

---

## Verification & Tests

- Verify every image path (`docs/assets/screenshots/*.png`, `public/icons/...`) and relative Markdown link resolves to an existing file in the repository.
- Verify `README.md` is strictly in English and `README.es.md` is strictly in Spanish with 100% section/visual parity.
- Run `npm run format` (or `npm run verify:quiet`) to ensure Prettier formatting passes on both Markdown files.
- **Tier-1 Sync:** Mark Task 24B.2 `[x]` in `docs/tasks/phase-24/phase-24b-readme-showcase-and-oss-governance/index.md` and commit with `docs(readme): redesign README.md and README.es.md into visual-first showcase`.
