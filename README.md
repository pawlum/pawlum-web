<div align="center">

<img src="public/icons/icon-192x192.png" alt="Pawlum Logo" width="72" height="72" />

# Pawlum

**Private, Local-First reading tracker, distraction-free eBook reader, and modular habit analytics studio.**

🌐 **English** | [Leer en Español](README.es.md)

<p>
  <a href="https://pawlum.github.io/pawlum-web/">
    <img src="https://img.shields.io/badge/Live_Demo-Open_Pawlum-2563EB?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Open Live Demo" />
  </a>
</p>

<p>
  <a href="https://github.com/pawlum/pawlum-web/actions/workflows/ci.yml">
    <img src="https://github.com/pawlum/pawlum-web/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Angular-22%2B-DD0031?style=flat-square&logo=angular" alt="Angular 22+" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=flat-square&logo=tailwind-css" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript" alt="TypeScript 6.0" />
  <img src="https://img.shields.io/badge/PWA-Local--First_%26_Offline-0F766E?style=flat-square" alt="Local-First Offline PWA" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-AGPL--3.0-16A34A?style=flat-square" alt="AGPL-3.0 License" />
  </a>
</p>

</div>

---

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/dashboard-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/screenshots/dashboard-light.png" />
    <img alt="Pawlum Dashboard Preview" src="docs/assets/screenshots/dashboard-light.png" width="100%" />
  </picture>
</div>

---

## Key Highlights

- **Modular architecture:** Focused modules keep the shell, domain services, catalog, analytics, Explore, Reader, Audiobook and Settings maintainable. The global stylesheet assembles separate base, form, modal, card and motion styles.

- **Catalog performance in v3.6.0:** Chromium benchmarks at 4× CPU throttling verify the 60 FPS scroll engine on mounted book and saga views within an 18.5 ms average frame budget. The raw initial production bundle stays below 850 kB. Feature translations and Settings Search load on demand.

- **100% Local-First & Private PWA:** Your library stays on your device in ACID-resilient **IndexedDB v10** (`audiobookFiles`, `audiobookMetadata`, `settingsHandles` for local folder sync, `metadataCache` TTL LRU, `readingAnnotations`, `ebookFiles`, `ebookMetadata`, `bookCovers`) with `zod` runtime validation, **100% Offline Mode**, `BroadcastChannel` cross-tab sync, **Local Folder Auto-Backup Sync** (`window.showDirectoryPicker()` rolling/dated/both `.ZIP` backups with snapshot rotation, direct restore, mobile-clear copy, and download/`Web Share API` `.ZIP` fallback), optional **OWASP `PBKDF2` + `AES-GCM-256` encrypted `.ZIP` backups** with SHA-256 integrity checks (with opt-in `includeAudiobooks: false` binary packaging), **1-click CSV migration** from **Goodreads**, **The StoryGraph**, and **Calibre** (plus Goodreads-compatible CSV export), and **local client-side eReader import** from **KOReader** (`.lua`/`.json`) and **Kobo** (`KoboReader.sqlite` via lazy `sql.js` WASM Worker + exported `.txt`/`.md`/`.json` highlights) with dry-run matching and duplicate detection—zero servers, zero tracking.
- **Interactive Dashboard, Rereads, Shelves & Multi-Format Library:** Track parallel active reads with inline page updates, a rolling **Last 30 Days Activity** calendar (compact clickable cat-paw cells under `feline` opening a compact day-detail modal), **Currently Reading** theme-aware progress (`feline` ear accent & yarn-ball bar), a bottom single-row scrollbar-free **Quick Discovery Shelf** (cozy wooden bookshelf ambiance in `feline`, offline TBR fallback & 1-click `+ Save`), an opt-in discreet draggable **Orange Cat Reading Familiar** reporting live daily reading stats and readable active book titles (collapsible, viewport-clamped, persisted, `/settings`-governed, auto-hidden in `/reader/:id`), **multi-read / reread history** with full analytics parity, **custom shelves**, **physical book lending tracker** with 1-click return, **catalog multi-select bulk editing** with ACID batching + Undo, and an inline **Quote/Note Recall** Bento widget. Manage **Physical, eBook, and Audiobook** editions simultaneously across 3 catalog views, separated editorial synopses & unified quotes/notes/bookmarks (`?cfi=` reader sync + **shareable PNG Quote Cards** across 4 styles × 3 ratios), isolated **Discarded / Vetoed** books with duplicate-veto warnings, advanced filters, and a **Sagas & Series** visual showcase gallery (`Showcase | Compact` persisted modes, fanned covers & physical shelf ledge, segmented per-volume progress bar with Feline yarn-ball/paw/ear motifs, dedicated mobile dock icon, **Discontinued** saga cascades, Missing-Volume Radar, saga metadata lookup, and a `max-w-5xl` `SagaDetailModal` with large `aspect-[2/3]` volume cards & toggleable **Organize** mode).
- **Integrated Distraction-Free eBook & PDF Reader (`/reader/:id`):** Attach DRM-free `.EPUB`, `.PDF`, `.MOBI`, `.AZW3`, `.KF8`, `.AZW`, `.FB2`, `.CBZ`, `.TXT`, `.MD`, and `.HTML`/`.HTM` files locally via lazy-loaded `foliate-js` (with sanitized reflowable adapters for `.TXT`/`.MD`/`.HTML` and Kindle `.KF8`/`.AZW`) and a lazy native **`pdfjs-dist` PDF viewer** (offline same-origin worker, zoom controls, outline/TOC, search, and reading-theme filters). Includes 5 reading themes, 4 font families, CFI bookmarks, full-text search, multi-anchor piecewise physical-page calibration, customizable keyboard shortcuts, and automatic `ReadingLog` session tracking.
- **100% Local Format Converter & Non-Blocking Background Task Center:** Convert DRM-free files privately off-main-thread via a lazy Web Worker (`TXT`/`MD`/`HTML`/`FB2`/`EPUB`/`MOBI`/`AZW3`/`KF8`/`AZW` ↔ `EPUB`/`HTML`/`MD`/`TXT`/`PDF`/`FB2`/`RTF`/`MOBI` and `CBZ` → `PDF`; lossy `PDF → EPUB` is intentionally excluded in the web client). Minimize active conversions to continue browsing and trigger **Download** or **Replace linked eBook** directly from the **Background Task Center** (`<app-top-header>` pill + floating fallback on headerless routes, desktop popover & mobile GPU bottom-sheet), which also tracks `.ZIP`/encrypted backups, Local Folder Sync, Metadata/Cover Enrichment, Kobo/KOReader imports, and audiobook processing with live progress, cancellation, retry, configurable auto-dismiss, and opt-in background **Web Notifications** when the tab is hidden.
- **Local-First Audiobook Engine & Background Player (`/listen/:id`):** Attach multi-format DRM-free audiobooks (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) with client-side ID3v2/MP4 tag & chapter extraction, quota pre-flight, and multi-track reordering. Includes pitch-preserved variable speed (`0.5×–3.0×`), configurable skip intervals, auto-rewind after long pauses, **Sleep Timer** (`15/30/45/60` min, custom, end-of-chapter, 10s volume fade-out), timestamped audio bookmarks, lock-screen / Bluetooth headset **`Media Session API`** controls, persistent `@defer` cross-route mini-player, immersive `100dvh` `/listen/:id` view (with Feline SVG wound yarn-ball scrubber), automatic `ReadingLog` session tracking (counting toward streaks with listening duration + decimal `%` tramo in Activity), and **bidirectional hybrid Reading ↔ Audiobook progress sync** with non-destructive choice prompts, 1-click rollback, and physical-page alignment without ever overwriting `totalPages` or inflating physical `pagesRead` stats.
- **Modular Analytics Studio (`/stats`):** 17 customizable Bento widgets with **5 curated layout presets** (`Editorial`, `Minimalist`, `Habits & Pace`, `Collection & Sagas`, `Deep Data`) powered by Angular Signals and native SVG/CSS—featuring a **365-day activity heatmap** (cat-paw SVG cells under `feline` + compact day drilldown), **Ownership & Purchase Spending** analytics (strictly grouped per currency with period/all-time spend and avg cost per book/page), interactive **Reading Speed Test (WPM)** & ETA forecasts, windowed **Full Reading Sessions History** (with clickable book rows opening book details from both Dashboard and `/stats`), **shareable PNG Reading Cards** with Web Share API, and a unified **Book & Saga Sharing Studio** (spoiler-safe summaries, portable `.json` snapshots & legal local eBook share).
- **Explore & Discovery Hub (`/explore`):** Search books, authors, and **sagas** without leaving Pawlum, browse strictly language-filtered **New Releases**, **Recommended Sagas** (author sagas + bilingual curated root-genre map, Volume 1 cover fallbacks from local library & cached lookup, powered by **Saga Metadata Engine v2** with Wikidata `EntitySearch` + bidirectional `P527`/`^P179` ordinals), and native localized **Top 10 → Top 50 Trending** lists (**Apple Books + Open Library + Google Books** with instant stale-card clearing + reduced-motion-safe spinner/skeletons & `AbortController` guards), import complete sagas in **1 click** via the `@defer` **Saga Preview & Bulk Import** modal (with local deduplication & atomic `pending` linking to `/series`), expandable desktop **"Your Authors"** with library book counts & proactive cached avatars, open enriched cached **Author Profiles** across `/explore`, `/books`, and `/series` (language-prioritized editions + **Author Sagas**), inspect read-only previews with **1-click quick-add**, and get private local-only **"For You"** (multi-author interleaved) + **"Discover something new"** (unread root genres) recommendations powered by the shared **Smart Genre Taxonomy** engine.
- **ISBN Barcode Scanner & 5-Source Metadata:** Scan barcodes via native `BarcodeDetector` or local `ZXing-WASM`, paired with a progressive 5-provider waterfall (**Open Library**, **Google Books**, **Wikidata**, **Apple Books ES**, **Internet Archive / Crossref**) and client-side Canvas cover optimization.
- **Multi-Theme Engine, Pure AMOLED, Unified Sheets/Drawers & Offline Typography:** 3-axis CSS variable engine (`feline` default, `editorial`, and `minimal` theme packs × `light` / `dark` / **Pure AMOLED** / `system` × 5 WCAG AA accents) with zero-FOUC initialization, 5 vendored offline Latin `.woff2` fonts (zero external font requests), permanent full-color **Cat-Reading-Book** Pawlum brand logo, universal **Orange Cat Reading Familiar**, 4-edge dockable desktop shell, symmetric mobile floating dock (`< 768px`), contextual **Top Header Bar** (`Ctrl+K` search, interactive progressive flame **Streak Modal**, `+ Add Book`), **unified GPU Bottom-Sheets & Side-Drawers** (large detail/editor modals slide in as full-height desktop side drawers opening opposite the active lateral dock by default with `auto` / `right` / `left` configuration in `/settings`, while compact/medium modals use bottom sheets), configurable **Content Width** (`standard` / `wide` / `fluid`), $O(1)$ adaptive cover tinting (`--book-tint`), strict reduced-motion support, and live **`es` / `en`** switching.

---

## Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/catalog-desktop.png" alt="Pawlum Catalog View" width="100%" />
      <br />
      <sub><strong>Versatile Catalog</strong> — 3 view modes, progressive windowing &amp; deep filtering</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/analytics-desktop.png" alt="Pawlum Analytics Studio" width="100%" />
      <br />
      <sub><strong>Analytics Studio</strong> — 17 customizable Bento widgets &amp; 365-day heatmap</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/reader-desktop.png" alt="Pawlum Integrated eBook Reader" width="100%" />
      <br />
      <sub><strong>Distraction-Free Reader</strong> — Local EPUB/PDF/CBZ/MOBI/TXT/MD reader with auto-session tracking</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/mobile-showcase.png" alt="Pawlum Mobile Experience" width="100%" />
      <br />
      <sub><strong>Mobile-First Parity</strong> — Floating 2-edge dock, zero overflow down to 320px</sub>
    </td>
  </tr>
</table>

---

The saga detail drawer uses focused sections for its showcase, volume organization and metadata editing.

## Quick Start

```bash
git clone https://github.com/pawlum/pawlum-web.git
cd pawlum-web && git checkout develop
npm install
npm run dev
```

<details>
<summary><strong>Tech Stack &amp; Architecture</strong></summary>

Books drawers, forms, metadata, scanner, and parsers are organized into focused modules with stable public interfaces.

- **Framework:** Angular 22+ (Standalone Components, Signals, `@if`/`@for`, `OnPush`, `@defer`, Lazy Routes)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`) + semantic `@theme` tokens
- **Validation & Security:** `zod` (`jitless` CSP-safe), strict Content Security Policy, XHTML/HTML eBook sanitizer (`script-src 'none'`), Web Crypto (`PBKDF2` + `AES-GCM-256`)
- **Local Storage & Offloading:** IndexedDB v10 (`audiobookFiles`, `audiobookMetadata`, `settingsHandles`, `metadataCache`, `readingAnnotations`, `ebookFiles`, `ebookMetadata`, `bookCovers` LRU `ObjectURL` cache) + Dedicated Web Workers for `.ZIP`/CSV/crypto, SQLite import, and local format conversion
- **eBook, PDF & Barcode Engines:** Lazy-loaded `foliate-js`, `pdfjs-dist` (offline same-origin worker), and local `ZXing-WASM` (`barcode-detector`)
- **Icons & Testing:** Pure Lucide SVG registry (`src/app/core/icons/`), Vitest 5, Playwright E2E, ESLint + `angular-eslint`, Prettier

</details>

<details>
<summary><strong>Quality &amp; Verification Commands</strong></summary>

| Command                      | Description                                                                           |
| :--------------------------- | :------------------------------------------------------------------------------------ |
| `npm run verify:quiet`       | Token-optimized gate (auto-fixes format/lint + compact `check`/`lint`/`test`/`build`) |
| `npm run verify`             | Full verbose quality gate (`check` + `lint` + `format` + `test` + `build`)            |
| `npm run verify:fast`        | Quick quality gate (`check` + `lint` + `format` + `test`)                             |
| `npm run test:file -- <f>`   | Run Vitest on a single spec file with minimal output                                  |
| `npm run check`              | Strict TypeScript type checking (`app` and `spec`)                                    |
| `npm run lint`               | ESLint + `angular-eslint` + template accessibility rules                              |
| `npm run format`             | Prettier formatting and Tailwind v4 class sorting check                               |
| `npm test`                   | Run Vitest unit & component tests                                                     |
| `npm run test:e2e`           | Run Playwright End-to-End browser tests                                               |
| `npm run screenshots:readme` | Opt-in Playwright generator for curated `docs/assets/screenshots/` assets             |
| `npm run build`              | Production build to `dist/pawlum/browser`                                             |

</details>

<details>
<summary><strong>Branching &amp; Engineering Documentation</strong></summary>

- **`main`:** Production branch deployed automatically to GitHub Pages via verified Pull Requests from `develop`.
- **`develop`:** Primary integration branch for daily feature (`feat/*`), fix (`fix/*`), refactor (`refactor/*`), and docs (`docs/*`) work.
- **Engineering Docs:** [`AGENTS.md`](AGENTS.md), [`CONTEXT.md`](CONTEXT.md), [`docs/TASKS.md`](docs/TASKS.md), [`docs/ROADMAP.md`](docs/ROADMAP.md), and [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).

</details>

---

## Contributing, Community & License

Contributions, bug reports, and ideas are welcome! Read the [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before opening a Pull Request, or check [Security Policy](SECURITY.md) for vulnerability reporting.

Have feedback or a feature idea? Open a [GitHub Issue](https://github.com/pawlum/pawlum-web/issues/new/choose) or join [GitHub Discussions](https://github.com/pawlum/pawlum-web/discussions).

Licensed under the [AGPL-3.0 License](LICENSE).
