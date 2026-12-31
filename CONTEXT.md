# CONTEXT.md - Pawlum Architecture & Source Map

## 1. Project Overview

- **Pawlum:** Minimalist, private, **Local-First** PWA for personal reading tracking, saga management, session logging, eBook reading, and habit analytics.
- **Persistence:** 100% client-side (`IndexedDB` v10 primary + `LocalStorage` fallback); zero mandatory backend. Keep domain contracts serializable, UUID-identified, and UTC ISO-8601 timestamped for future native/cloud sync.
- **Branching:** `develop` (integration) → `main` (production, GitHub Pages via `deploy.yml`). See `AGENTS.md` Rule 5 and `.agents/skills/release-lifecycle/SKILL.md`.

## 2. Architecture Decisions (ADR Summary)

- **Books modularization (35F):** Detail and form drawers compose focused sections; metadata, scanner, camera, quote rendering and binary parsing delegate to feature-local helpers while retaining their public facades.

- **Modularization (35E):** Core, shared, domain and analytics facades delegate focused helpers; the saga detail drawer composes OnPush sections and scoped metadata/status controllers while preserving cover retention and the public outputs.

- **Scroll and bundle hardening (35D):** `ScrollActivityService` gates catalog hover transitions and defers `CoverColorService` work during active scroll without disabling native hit testing; route-scoped translation domains and Settings Search entries load lazily. The production initial bundle measured `813.79 kB` at closeout.

1. **Angular 22+ Signal-First:** Standalone `OnPush`, native `@if`/`@for`/`@defer`, lazy routes, Signals only (no `BehaviorSubject` in production).
2. **3-Axis Theme Engine & Dockable Shell (Tailwind v4 `@theme`):** Orthogonal `html[data-theme-pack]` (`feline` default, `editorial`, `minimal` via `THEME_PACK_REGISTRY` in `theme-pack.model.ts`) × `html[data-color-mode]` (`light`/`dark`/`amoled`/`system` — Pure AMOLED keeps `.dark`) × 5 WCAG AA `[data-accent]` palettes, modular `src/styles/{fonts,tokens.base,accents}.css` + `src/styles/themes/*.theme.css`, 5 vendored offline Latin `.woff2` fonts in `public/fonts/` (`font-src 'self'`), anti-FOUC `public/theme-init.js`, and permanent full-color Cat-Reading-Book `<app-brand-logo>` (`variant: 'auto' | 'color' | 'mono'`). Desktop `SidebarComponent` (4-edge magnetic drag-and-snap, `dock-snap.utils.ts`, deduplicates `+ Add Book` when `<app-top-header>` is visible), mobile floating `BottomNavComponent` (`bottom`/`top`, safe-area aware), and boundary-safe `<app-top-header>` (`@shared`, opt-out via `showTopHeader`, left-aligned search in top-dock, interactive streak flame opening `@defer` `<app-reading-streak-modal>`, hidden on secondary/reader routes). Unified `--page-max-width` workspace width (`contentWidth`: `standard` `1720px` / `wide` `2048px` / `fluid` `100%`), `CoverColorService` `--book-tint` ambient wash (neutral fallback when `adaptiveCoverTint` is off), `withViewTransitions`, ultrawide `@container` grids, and strict `reduced-motion` guards.
3. **Bundle & Runtime Efficiency:** Pure SVG `<svg [lucideIcon]>` registry (`core/icons/`), Zod `jitless: true` tree-shaking (`zod-config.ts`), lazy `en.ts` locale (`I18nService`), `@defer` modals/widgets, `content-visibility: auto`, progressive `IntersectionObserver` windowing, `120ms` debounced search, `transition-all` banned.
4. **Media, Modals & Sync:** `ImageOptimizerService` compresses covers (`<= 400px`, `0.75` WebP/JPEG). `ReadingLog` mutations bidirectionally sync `Book.currentPage` and status. Non-system modals use the unified GPU sheet/drawer engine (`src/styles/sheets.css`, `SheetPresentationService`, `sheet-close.utils.ts`) with `modalDrawerSide` (`auto` opposite lateral dock, `right`, `left`), `host` Escape, `viewChild()` focus, and ref-counted `UiStateService` scroll locks.
5. **IndexedDB v10, Crypto v2 & Workers:** Stores: `books` (`by_status`), `readingLogs` (`by_bookId`, `by_date`), `seriesMetadata`, `ebookFiles`, `ebookMetadata`, `bookCovers` (Blob), `readingAnnotations` (`by_bookId`, `by_type`), `metadataCache` (`by_expiresAt`, `by_lastAccessedAt`, 150-entry LRU, 7d book / 14d saga TTL, excluded from backups), `settingsHandles` (File System Access `FileSystemDirectoryHandle`, excluded from backups, cleared on factory reset), `audiobookFiles` (`keyPath: 'id'`, `by_bookId`, lazy binary helpers in `storage-adapter-audiobook.utils.ts`), `audiobookMetadata` (`keyPath: 'bookId'`, lightweight index only at startup). Ref-counted `250`-entry LRU `CoverBlobService` + `ResolveCoverPipe`. `TabSyncService` (`BroadcastChannel('bookstack-sync')`). `foliate-sanitizer.utils.ts` + `<meta CSP script-src 'none'>`. `backup-crypto.utils.ts` v2 (`600_000` PBKDF2-SHA256 + AES-GCM AAD, v1 decrypt preserved). `zip-archive.utils.ts` bounds + SHA-256 `integrity.json`. Heavy `.ZIP`/crypto runs in `portability.worker.ts`, SQLite import in `kobo-sqlite.worker.ts`, local format conversion in `ebook-converter.worker.ts` (all with main-thread fallback), and native `.PDF` rendering via lazy `pdfjs-dist` (`assets/pdfjs/pdf.worker.min.mjs`).
6. **i18n & External Data:** Bilingual `es` (default) / `en` (lazy) via `I18nService` + memoized `date-formatter.ts`. 5-source metadata waterfall (Open Library, Google Books, Wikidata SPARQL, Apple Books ES, Internet Archive/Crossref) with progressive streaming, tiered timeouts (`4500ms`/`3500ms`), and `AbortController`. `DataPortabilityService` handles JSON (light/full), RFC 4180 CSV (Goodreads/StoryGraph/Calibre presets), and `.ZIP` bundles.

## 3. Semantic Source Map

Use this map to find source files and read the ranges relevant to the task. Inspect generated artifacts or dependency metadata by path when needed.

```text
src/
├── index.html                                 # Root HTML, strict CSP, theme-init.js, PWA icons
├── main.ts                                    # Entry (zod-config.ts FIRST, then bootstrapApplication)
├── test-setup.ts                              # Vitest setup (zod-config.ts, fake-indexeddb, matchMedia)
├── styles.css                                 # Tailwind v4 @theme entry importing modular styles/
├── styles/                                    # fonts.css, tokens.base.css, accents.css, sheets.css, base.css, forms.css, modals.css, cards.css, cards-tint.css, motion.css, themes/{editorial,minimal,feline}.theme.css
└── app/
    ├── app.config.ts / app.routes.ts          # Root config & lazy routes (/, /books, /series, /explore, /stats, /settings, /about, /reader/:id, /listen/:id)
    ├── app.ts / app.html / app-shell.utils.ts # Shell (<app-sidebar>, <app-top-header>, <main>, <app-bottom-nav>, @defer modals)
    ├── core/                                  # @core/* — zero domain/feature imports
    │   ├── zod-config.ts                      # Global Zod jitless: true config
    │   ├── components/{sidebar,bottom-nav,brand-logo,confirm-dialog,command-palette,pwa-update-banner}/
    │   ├── errors/global-error-handler.ts     # Filters benign ResizeObserver loop ErrorEvents
    │   ├── i18n/                              # i18n.{types,service}.ts, lazy-i18n.resolver.ts, es.ts, en.ts (lazy), domains/ (route-scoped lazy dictionaries)
    │   ├── icons/                             # lucide-icons.ts, lucide-icon.ts
    │   ├── models/                            # analytics-layout, app-preferences, audiobook-storage, background-task, catalog-preferences, series-preferences, command-palette, confirm-dialog, keyboard-shortcuts (+ lazy capture utils), metadata-cache, reading-familiar, theme-pack
    │   ├── routing/bookstack-title.strategy.ts
    │   ├── schemas/app-preferences.schema.ts
    │   ├── services/                          # app-preferences (incl. modalDrawerSide), background-task, confirm-dialog, cover-blob, cover-color, dock-position, keyboard-shortcuts, metadata-cache, network-status, pwa-install, scroll-activity (catalog hover, ambient motion and cover tint scheduling), sheet-presentation, storage-adapter (+ idb/binary/audiobook/prefs utils), tab-sync, theme, ui-state, undo-history
    │   └── utils/                             # app-preferences-mutations, app-shell-layout, audiobook-session, background-notifications, background-task-{format,lifecycle}, cover-blob-migration, cover-color-sampling, date-formatter, device-input, dock-snap, header-route, indexeddb-{client,schema}, metadata-cache, sheet-close, storage-adapter-stores utils
    ├── shared/                                # @shared/* — zero feature imports
    │   ├── components/{annual-goal-editor-modal,background-tasks-panel,background-tasks-pill,day-activity-modal,entity-share-modal,global-toast,reading-familiar,reading-sessions-history-modal,reading-speed-test-modal,reading-streak-modal,streak-flame-icon,top-header,ui-select}/  # entity-share-modal.utils, reading-familiar-position.utils
    │   ├── data/reading-speed-passages.ts     # Curated bilingual es/en passages + 3 MCQs each
    │   ├── pipes/resolve-cover.pipe.ts        # Resolves idb-cover://<bookId> with ref-counting
    │   ├── schemas/entity-share-snapshot.schema.ts  # Zod v4 portable book/saga share snapshots
    │   └── utils/{book-display,entity-share-card,reading-speed,streak-tier,web-share}.utils.ts
    ├── domain/                                # @domain/* — zero feature imports
    │   ├── books/{models,schemas,services,utils}/   # book.model, ebook.model, audiobook.model, audiobook{,-summary}.schema, reading-goals.schema, books.service (+ addMany, books-mutation/books-cascade/books-hydration/books-shelf utils, reading-stats-compute utils), audiobook-storage.service (lazy), audiobook-sync.utils, ebook-storage.service, rating-reminder.service (+ rating-reminder.utils), reading-log.service, ebook-sync.utils, genre-taxonomy.{data,utils}, tag-normalization.utils, temporal-bounds.utils
    │   └── series/{models,schemas,services,utils}/  # series.model, series.schema, series.service, series.utils (+ series-key/filter/filter-state/sort and series-volume-gaps utils)
    └── features/                              # @features/*
        ├── dashboard/                         # (/) pages/dashboard-page, utils/{streak-tier,monthly-activity}.utils.ts, components/{currently-reading-hero (+ yarn-progress-bar),reading-streak-widget,annual-goal-card,monthly-activity-widget,discovery-shelf-widget,recent-activity-feed}
        ├── books/                             # (/books)
        │   ├── i18n/                          # hybrid-sync{,.en}.i18n.ts
        │   ├── models/                        # book-metadata.model, catalog-filter.model
        │   ├── schemas/                       # book-metadata.schema.ts facade + metadata/
        │   ├── services/                      # barcode-decoder, camera-stream, reading-stats, catalog-filter, image-optimizer, command-palette-data, book-metadata, ebook-metadata-extractor, audiobook-metadata-extractor (lazy)
        │   ├── types/foliate-js.d.ts
        │   ├── utils/                         # audio-mp4-parser/atoms/text, audio-tag-parser, book-metadata-cache/batch, camera-constraints/track, quote-card-export/themes/text, ebook-metadata-merge/diff, audiobook-attach, book-form (facade + validation/payload/actions/format), book-modal-enrichment, book-edit-diff, camera-selection, catalog-filter (barrel, matchers, indexed filtering, counts and sorting), ebook-metadata-merge, ebook-text-document, isbn, metadata-fusion, metadata-providers, pdf-metadata (lazy), tag-normalization
        │   ├── pages/books-page/              # books-page + books-page-actions.service + books-bulk/books-shelf-filter utils
        │   ├── components/modals/book-detail-modal/ # drawer shell, media controller, progress/session utils, and cover-rail/media-cards/metadata/sessions sections
        │   ├── components/modals/book-{create,edit}-modal/ # create operations and edit media controller
        │   └── components/                    # cards/{grid,detailed,compact-row}, modals/{create,edit,detail,advanced-filters (taxonomy and ranges),custom-shelves,ebook-attach,audiobook-attach,rating-prompt,reading-log-editor}, form/{book-form-fields (tab components + editorial section),metadata-lookup,cover-picker,isbn-scanner,tag-chips-input}, catalog/{toolbar,shelves-strip,bulk-action-bar}
        ├── analytics/                         # (/stats) models/, services/analytics.service.ts, utils/{analytics-dataset,analytics-period-comparison,analytics-equality,analytics-author-genre-dist,analytics-publication-eras,analytics-hall-of-fame,analytics-tbr-eta,analytics-saga-session,analytics-projection,analytics-highlights,analytics-spending,hybrid-distribution,reading-card-export,reading-card-canvas,reading-card-layout}.utils.ts, components/{layout,modals (+ presets-modal),widgets (+ ownership-spending-widget)}, pages/stats-page/
        ├── explore/                           # (/explore) models/{explore,explore-recommendations,explore-saga}.model.ts, schemas/{explore,explore-author,explore-recommendations,explore-saga}.schema.ts, services/{author-profile,explore-background-enrichment,explore-discovery,explore-saga,local-recommendations.provider}.service.ts, utils/{author-bibliography,curated-sagas-by-genre.data,explore-fusion,explore-genre-normalization,explore-library-lookup,explore-providers,explore-saga-providers,reader-taste-profile}.utils.ts, components/{author-detail-modal,explore-search-bar,explore-book-card,explore-author-panel,explore-book-preview-modal,explore-saga-card,explore-saga-preview-modal}, pages/explore-page/
        ├── series/                            # (/series) styles/saga-showcase.css (lazy), models/series-metadata-lookup.model.ts, services/series-metadata-lookup.service.ts, components/{toolbar,advanced-filters-modal,saga-bento-card,saga-segmented-progress,saga-detail-modal (hero, summary, lookup, volumes, bulk linker, metadata and discontinue sections; metadata and status controllers)}, pages/series-page/
        ├── settings/                          # (/settings) models/{backup-crypto,cover-enrichment,data-health,data-portability,ebook-converter,ereader-import,local-folder-sync,portability-worker,settings-navigation (+ search-entries-core/data)}, schemas/{backup,ereader-import}.schema.ts, services/{cover-enrichment,data-health,data-portability,ebook-converter,ereader-import,kobo-sqlite-parser,local-folder-sync,metadata-auto-sync,portability-worker}, workers/{ebook-converter,kobo-sqlite,portability}.worker.ts, utils/{backup-crypto,passphrase-strength,backup-merge,converter-{dom-parsers,fb2-rtf-writers,mobi-writer,package-parsers,parsers,pdf-core,pdf-images,pdf-writer,text,writers},cover-enrichment-merge,cover-visual-assistant,csv-catalog,csv-external-presets,csv-primitives,data-health-analyzers,data-portability-{covers,export,format,import,import-runner,reset,storage,stores,task},ebook-converter-background,ebook-converter-ui,ebook-converter{,.en}.i18n,ebook-export-tree,ereader-matching,kobo-highlights-parser,kobo-sqlite-mapper,koreader-parser,local-folder-sync,metadata-audit,storage-breakdown,zip-archive,zip-backup-{export,import,integrity,restore},zip-backup}.utils.ts, components/{18 panels incl. settings-audiobook-section, settings-background-tasks-section, storage-audiobook-manager, ebook-converter-panel + @defer ereader-import-modal, ebook-converter-modal (migrated to shared sheets.css; legacy ebook-converter-modal.css deleted)}, pages/settings-page/
        ├── about/                             # (/about) i18n/about-i18n.service.ts (lazy), pages/about-page/
        ├── audiobook/                         # (/listen/:id + @defer mini-player) i18n/, models/audiobook-player.model.ts, services/{audiobook-audio-deck,audiobook-player.service,audiobook-session-tracker.service,audiobook-sleep-timer}.ts, utils/{audiobook-audio-element,audiobook-playback,audiobook-player-persistence,media-session-bridge}.utils.ts, components/{audiobook-mini-player,audiobook-chapters-drawer,audiobook-bookmarks-drawer,audiobook-sleep-timer-sheet,audiobook-speed-sheet}/, pages/listen-page/
        └── reader/                            # (/reader/:id) models/reader.model.ts, services/{reader-calibration-sync,reader-loader,reader-persistence,reader-session-tracker,reader-ui,reader-undo-coordinator}.service.ts, utils/{foliate-mount,foliate-sanitizer,foliate-view-helpers,pdf-reader-helpers,pdf-reader-render,reader-bookmarks,reader-browser,reader-calibration,reader-iframe-gestures,reader-keyboard,reader-progress,reader-stylesheet,reader-tap-zone,reflowable-document-adapter}.utils.ts, components/{viewport,pdf-reader-viewport,hud,toc-drawer,search-drawer,bookmarks-drawer,appearance-panel,selection-popover}, pages/reader-page/

tests/e2e/                                     # 51 Playwright specs (+ fixtures/sample-book.{epub,pdf,md,txt}, incl. phase-35a-background-task-center-shell.spec.ts, phase-35b-background-pipelines-and-converter.spec.ts & phase-35c-unified-modal-sheets-and-side-drawers.spec.ts)
assets/pdfjs/                                  # Copied at build: pdf.worker.min.mjs (lazy pdfjs-dist worker, offline cached)
assets/wasm/                                   # Copied at build: zxing_reader.wasm, sql-wasm.wasm (lazy sql.js worker)
public/fonts/                                  # 5 vendored offline Latin .woff2 fonts (~166 KB, CSP font-src 'self')
public/theme-init.js                           # Synchronous pre-paint theme/accent/reduced-motion/content-width IIFE
scripts/verify-quiet.mjs                       # Quiet cached verification gate
scripts/capture-readme-screenshots.mjs         # Opt-in README screenshot generator
```

## 4. Phase Planning

1. **Discovery:** For a `/grill-me` interview, ask questions in Spanish using the current client's question mechanism and identify the recommended option when there is a trade-off.
2. **Specifications:** Write the phase index and atomic task files under `docs/tasks/`. Give each task a `## Target Files & Line Pointers` section with the relevant files or symbols, the expected behavior, and verification criteria.
3. **Closeout:** Follow [the project rules](AGENTS.md#2-core-rules) for task checkoffs, phase documentation, versioning, and integration.
