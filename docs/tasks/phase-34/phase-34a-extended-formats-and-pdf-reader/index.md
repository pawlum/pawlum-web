# Phase 34A: Extended eBook Formats & Native Lazy PDF Reader

- **Status:** Planned (Ready for Implementation)
- **Target Version:** `3.6.0` (shared release across Phase 32, Phase 33A, Phase 33B, Phase 34A & Phase 34B — do **NOT** bump `package.json`)
- **Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Expand Pawlum's DRM-free eBook pipeline from 5 formats (`.EPUB`, `.MOBI`, `.AZW3`, `.FB2`, `.CBZ`) to **10 formats** by adding **`.PDF`**, **`.TXT`**, **`.MD`**, **`.HTML`/`.HTM`**, and **`.KF8`/`.AZW`** (excluding `.CBR` to avoid heavy/proprietary WASM unrar dependencies), and ship a lazy-loaded native `.PDF` viewer (`pdfjs-dist`) integrated seamlessly into `/reader/:id`.

---

## Architectural Guardrails

1. **Bundle Budget (`<= 985 kB` initial):** `pdfjs-dist` MUST be strictly lazy-loaded (`await import('pdfjs-dist')`) inside `/reader/:id` and `EbookMetadataExtractorService` only when handling a `.pdf` file. Copy `pdf.worker.min.mjs` into `assets/wasm/` (or `assets/pdfjs/`) via `angular.json` and cache it in `ngsw-config.json` for 100% offline PWA usage.
2. **CSP Compliance:** Zero `'unsafe-eval'`, zero `'unsafe-inline'`, zero remote CDN worker URLs (`GlobalWorkerOptions.workerSrc` must resolve to a same-origin `./assets/...` relative path). All `.HTML`/`.MD`/`.TXT` reflowable documents rendered in `foliate-js` MUST pass through `foliate-sanitizer.utils.ts` + `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`.
3. **Physical Pages SSOT:** Never overwrite `Book.totalPages` when attaching or syncing a `.PDF`/`.TXT`/`.MD`/`.HTML`/`.KF8`/`.AZW` file if `ebookPreservePhysicalPages` is active or manual physical pages exist. Store PDF page counts in `Book.ebook.estimatedPages` and map progress proportionally via `ebook-sync.utils.ts`.
4. **Offline & Privacy First:** 100% local parsing and rendering. Zero external network calls (even for PDF CMap/standard fonts if bundled locally or cleanly bounded).
5. **No IndexedDB Schema Bump Needed:** Existing `ebookFiles` and `ebookMetadata` stores in IndexedDB v10 already accept string `format` and `Blob` records. Only Zod schemas (`EbookFormatSchema`) and `EBOOK_MIME_TYPES` / `SUPPORTED_EBOOK_EXTENSIONS` expand.
6. **Reduced Motion & Mobile WCAG 2.1 AA:** All PDF viewer controls, zoom pills, page navigation, and HUD actions MUST maintain `>= 44×44px` touch targets, zero horizontal overflow at `320px–412px`, `100dvh` immersion, and honor `html[data-reduced-motion='reduce']`.

---

## Task Breakdown

- [x] **[Task 34A.1: Extended eBook Formats — Models, Zod Schemas, Metadata Extraction & Portability](task-34a.1-extended-ebook-formats-models-storage-and-metadata.md)**
- [x] **[Task 34A.2: Reflowable `.TXT`/`.MD`/`.HTML` & Kindle `.KF8`/`.AZW` Reader Adapters](task-34a.2-reflowable-txt-md-html-and-kindle-reader-adapters.md)**
- [x] **[Task 34A.3: Lazy Native `.PDF` Viewer (`pdfjs-dist`) in `/reader/:id` & Phase 34A E2E](task-34a.3-lazy-pdf-reader-viewport-sync-and-34a-e2e.md)**
