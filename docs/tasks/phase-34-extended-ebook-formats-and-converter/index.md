# Phase 34: Extended eBook Formats & Local Client-Side Format Converter

- **Status:** Future Roadmap Concept (Pending `/grill-me`)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Maximize supported DRM-free digital book formats inside Pawlum's reader and storage pipeline, and provide a 100% client-side, privacy-preserving format converter for viable format pairs (including exporting reflowable eBooks to PDF) executed off the main thread.

---

## Planned Workstreams

1. **Expanded eBook Format Support:**
   - Extend beyond the current 5 formats (`.EPUB`, `.MOBI`, `.AZW3`, `.FB2`, `.CBZ`) to cover the widest practical client-side set:
     - **`.PDF`** (native local viewer via lazy-loaded `pdf.js` or `foliate-js` PDF renderer with page-number sync, zoom, and text selection).
     - **`.TXT` / `.MD` / `.HTML` / `.HTM`** (clean typography wrapper into reflowable reader chapters).
     - **`.KF8` / `.AZW`** (unencrypted Kindle variants supported by `foliate-js`).
     - **`.CBR`** (evaluate lightweight WASM unrar feasibility vs. bundle/CSP constraints during `/grill-me`).
   - Update `ebook-metadata-merge.utils.ts`, file pickers, `manifest.webmanifest` `file_handlers`, and `i18n` labels.

2. **100% Local Client-Side Format Converter (Web Worker):**
   - Evaluate and implement conversions that are high-utility and reliable in-browser without any backend server:
     - **Reflowable $\leftrightarrow$ Reflowable:** `EPUB` / `FB2` / `HTML` / `MD` / `TXT` $\to$ clean `EPUB`, `HTML`, or `TXT`.
     - **Reflowable / Comic $\to$ `PDF`:** Convert `EPUB` / `FB2` / `TXT` / `MD` / `CBZ` into printable paginated `.PDF` locally (via client-side PDF generator / paged layout engine in a Web Worker or print-ready export).
   - **Technical Viability Guardrails (To confirm in `/grill-me`):**
     - Complex fixed-layout `PDF` $\to$ `EPUB` reflow is notoriously lossy in pure JavaScript (multi-column layouts, footnotes, headers/footers) and should either be scoped strictly to text-only extraction with a clear warning or excluded in favor of reliable conversions.
     - DRM-protected files remain strictly unsupported and clearly rejected with an informative notice.
     - All heavy conversion work must run in a lazy-loaded Web Worker with progress reporting, cancellation (`AbortController`), and strict memory/file-size bounds so the initial production bundle stays under budget.
