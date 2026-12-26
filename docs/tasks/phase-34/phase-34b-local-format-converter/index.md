# Phase 34B: Local Client-Side Format Converter & Web Worker Engine

- **Status:** Planned (Ready for Implementation after Phase 34A)
- **Target Version:** `3.6.0` (shared release across Phase 32, Phase 33A, Phase 33B, Phase 34A & Phase 34B — do **NOT** bump `package.json`)
- **Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Deliver a 100% private, client-side, off-main-thread eBook format converter for high-reliability format pairs (explicitly excluding lossy `PDF → EPUB` reflow in the web client), accessible both from `BookDetailModal` (convert & download or convert & replace linked eBook) and from `/settings?tab=data` (standalone converter for arbitrary local files).

---

## Supported Conversion Matrix (SSOT)

| Source Format                       | Supported Target Formats                | Notes                                                                                                                                               |
| ----------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.TXT`                              | `.EPUB`, `.HTML`, `.MD`, `.PDF`         | Clean paragraph & chapter detection                                                                                                                 |
| `.MD`                               | `.EPUB`, `.HTML`, `.TXT`, `.PDF`        | Preserves headings, TOC, emphasis, lists, quotes, code                                                                                              |
| `.HTML` / `.HTM`                    | `.EPUB`, `.MD`, `.TXT`, `.PDF`          | Strictly sanitized before conversion                                                                                                                |
| `.FB2`                              | `.EPUB`, `.HTML`, `.MD`, `.TXT`, `.PDF` | Preserves title, author, sections, cover                                                                                                            |
| `.EPUB`                             | `.HTML`, `.MD`, `.TXT`, `.PDF`          | Preserves chapters & metadata (DRM-free only)                                                                                                       |
| `.MOBI` / `.AZW3` / `.KF8` / `.AZW` | `.EPUB`, `.HTML`, `.MD`, `.TXT`, `.PDF` | DRM-free only (extracted via `foliate-js` `mobi.js`)                                                                                                |
| `.CBZ`                              | `.PDF`                                  | Exact page-per-image comic-to-PDF export                                                                                                            |
| `.PDF`                              | _(None — excluded in web)_              | Fixed-layout `PDF → EPUB` is intentionally excluded in the web client to avoid lossy/broken reflow; users can read `.PDF` natively in `/reader/:id` |

---

## Architectural Guardrails

1. **Zero Initial Bundle Impact:** Converter engines, Web Worker (`ebook-converter.worker.ts`), and modal/panel UI MUST be strictly lazy-loaded (`@defer` + dynamic `import()`). Initial bundle remains `<= 985 kB`.
2. **Off-Main-Thread & Cancellable:** Heavy parsing, EPUB ZIP packaging, and PDF generation run inside `ebook-converter.worker.ts` (with automatic main-thread fallback for test/worker-restricted environments), emitting granular progress (`0–100%` + stage key) and supporting `AbortController` cancellation.
3. **Strict Memory & Security Bounds:**
   - Reject DRM-protected files (`DRM_PROTECTED`) and files `> 100 MB` (`FILE_TOO_LARGE`) before allocating worker buffers.
   - Enforce ZIP entry count and uncompressed size bounds (reusing `zip-archive.utils.ts` limits).
   - Zero `'unsafe-eval'`, zero remote network calls (`offlineMode`-independent because 100% local).
4. **Physical Pages SSOT:** Replacing a book's linked eBook with a converted file MUST update `Book.ebook` (`format`, `fileName`, `sizeBytes`, `uploadedAt`, `estimatedPages`) and clear stale format-specific `lastCfi` while **preserving `Book.totalPages`**, `Book.currentPage`, `progressFraction` (mapped safely), and annotations.
5. **Modular File Sizes (`< 400` lines):** Split parsers, writers, PDF generator, worker protocol, and UI components cleanly so no file exceeds 400 lines.

---

## Task Breakdown

- [x] **[Task 34B.1: Pure Conversion Engines, PDF Writer & Lazy `ebook-converter.worker.ts`](task-34b.1-converter-engines-and-web-worker.md)**
- [ ] **[Task 34B.2: `@defer` Converter Modal in `BookDetailModal` & Standalone Converter Panel in `/settings?tab=data`](task-34b.2-converter-modal-and-settings-panel-ui.md)**
- [ ] **[Task 34B.3: Phase 34B Multi-Viewport E2E & Tier-2 Closeout (`v3.6.0`)](task-34b.3-34b-e2e-and-tier2-closeout.md)**
