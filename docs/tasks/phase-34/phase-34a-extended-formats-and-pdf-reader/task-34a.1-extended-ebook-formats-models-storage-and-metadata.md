# Task 34A.1: Extended eBook Formats — Models, Zod Schemas, Metadata Extraction & Portability

## Objective

Extend Pawlum's eBook format SSOT, Zod validation, metadata extraction, PWA `file_handlers`, `.ZIP` backup portability, and bilingual i18n to support **`.PDF`**, **`.TXT`**, **`.MD`**, **`.HTML`/`.HTM`**, and **`.KF8`/`.AZW`** (DRM-free only; `.CBR` explicitly excluded).

---

## Target Files & Line Pointers

- `package.json` — add `pdfjs-dist` dependency (do **NOT** bump app `version`; keep `3.6.0`).
- `angular.json` (`L20-L42`) — copy `pdf.worker.min.mjs` from `node_modules/pdfjs-dist/build` to `assets/pdfjs` so the worker loads same-origin & offline without CSP violations.
- `ngsw-config.json` — include `/assets/pdfjs/**` in the offline asset group.
- `src/app/core/models/ebook-storage.model.ts` (`L1-L15`) — expand `EbookFormat` (`'epub' | 'mobi' | 'azw3' | 'kf8' | 'azw' | 'fb2' | 'cbz' | 'pdf' | 'txt' | 'md' | 'html'`), `SUPPORTED_EBOOK_EXTENSIONS`, and `EBOOK_MIME_TYPES`.
- `src/app/domain/books/schemas/ebook.schema.ts` (`L1-L10`) — update `EbookFormatSchema` to match `EbookFormat`.
- `src/app/features/books/utils/ebook-metadata-merge.utils.ts` (`L30-L90`) — update `EXTENSION_FORMAT_MAP` (`.pdf`, `.txt`, `.md`, `.markdown`, `.html`, `.htm`, `.kf8`, `.azw`) and `MIME_FORMAT_MAP` (`application/pdf`, `text/plain`, `text/markdown`, `text/html`), update unsupported error message, and handle `.txt`/`.md`/`.html`/`.pdf` virtual page estimation cleanly.
- `src/app/features/books/utils/ebook-text-document.utils.ts` _(NEW, `< 300` lines)_ — pure utilities to parse `.TXT`, `.MD` (headings `#`–`###`, paragraphs, lists, blockquotes, emphasis, code blocks, safe HTML escaping), and `.HTML`/`.HTM` (extract `<title>`, `<meta name="author|description">`, heading-based TOC, strip `<script>`/`<style>`/`<iframe>` and event handlers), plus virtual page estimation (`~1,800` chars/page).
- `src/app/features/books/utils/pdf-metadata.utils.ts` _(NEW, `< 250` lines)_ — lazy-loaded `pdfjs-dist` helper to:
  - Configure `GlobalWorkerOptions.workerSrc = './assets/pdfjs/pdf.worker.min.mjs'`.
  - Detect password-protected / encrypted PDFs (`PasswordException`) and throw `EbookExtractorError('DRM_PROTECTED', ...)`.
  - Extract `title`, `author`, `publisher` (`Producer`/`Creator`), `publicationYear` (`CreationDate`), `estimatedPages` (`numPages`), outline/TOC preview (capped at 60 items), and optional rendered page-1 cover thumbnail (`<= 400px` via `ImageOptimizerService`, canvas-guarded in non-browser/jsdom test envs).
- `src/app/features/books/services/ebook-metadata-extractor.service.ts` (`L30-L120`) — route:
  - `'pdf'` → `extractPdfMetadata(file, this.imageOptimizer)`
  - `'txt' | 'md' | 'html'` → `extractTextDocumentMetadata(file, format)`
  - `'kf8' | 'azw'` → existing `assertMobiDrmFree()` + `foliate-js` `makeBook(file)`
- `src/app/features/books/components/modals/ebook-attach-modal/ebook-attach-modal.*` — update file picker `accept` attribute, format chips/helper text, and error copy.
- `src/app/features/settings/utils/zip-backup-import.utils.ts` (`L25-L35`) & `src/app/features/settings/utils/ebook-export-tree.utils.ts` — ensure all 11 `EbookFormat` values pass MIME/extension validation during `.ZIP` export/import and local folder sync.
- `public/manifest.webmanifest` (`L75-L93`) — add `.pdf`, `.txt`, `.md`, `.html`, `.kf8`, `.azw` to `file_handlers`.
- `src/app/core/i18n/domains/ebook.i18n.ts` & `src/app/core/i18n/domains/ebook.en.i18n.ts` — update supported format list strings and PDF password/DRM rejection copy (keeping `en` strictly in `*.en.i18n.ts`).

---

## Acceptance Criteria

1. `detectEbookFormat()` recognizes `.pdf`, `.txt`, `.md`, `.markdown`, `.html`, `.htm`, `.kf8`, `.azw` (plus existing `.epub`, `.mobi`, `.azw3`, `.fb2`, `.cbz`) and rejects `.cbr`, `.acsm`, `.kfx` with a clear `UNSUPPORTED_FORMAT` error.
2. `EbookMetadataExtractorService.extract()` extracts metadata + TOC + virtual pages for `.txt`, `.md`, `.html`, `.pdf` (including password-protected PDF rejection as `DRM_PROTECTED`), and `.kf8`/`.azw`.
3. `.ZIP` backup export & import round-trips `.pdf`, `.txt`, `.md`, `.html`, `.kf8`, `.azw` eBooks with SHA-256 `integrity.json` verification.
4. Initial production bundle size stays strictly `<= 985 kB` (`pdfjs-dist` is 100% lazy).
5. Unit tests cover `detectEbookFormat`, `ebook-text-document.utils`, `pdf-metadata.utils`, `EbookMetadataExtractorService`, and `zip-backup-import.utils` for all new formats.
6. Run `npm run verify:quiet` — must pass with zero warnings/errors.
