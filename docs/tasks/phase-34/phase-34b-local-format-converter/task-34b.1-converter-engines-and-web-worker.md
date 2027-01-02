# Task 34B.1: Pure Conversion Engines, PDF Writer & Lazy `ebook-converter.worker.ts`

## Objective

Implement the modular, 100% local eBook format conversion pipeline (normalized intermediate AST, source parsers, target writers for `.EPUB`, `.HTML`, `.MD`, `.TXT`, and `.PDF`, plus `ebook-converter.worker.ts` and `EbookConverterService`) with progress reporting, `AbortSignal` cancellation, DRM/size guards, and unit test coverage.

---

## Target Files & Line Pointers

- `src/app/features/settings/models/ebook-converter.model.ts` _(NEW, `< 150` lines)_:
  - `ConvertibleSourceFormat`, `ConvertibleTargetFormat = 'epub' | 'html' | 'md' | 'txt' | 'pdf'`
  - `CONVERSION_MATRIX: Readonly<Record<EbookFormat, readonly ConvertibleTargetFormat[]>>` (SSOT — `'pdf': []` explicitly empty)
  - `ConvertedSection`, `ConvertedImage`, `ConvertedDocument` (normalized AST with `title`, `author`, `language`, `cover?`, `sections[]` or `comicPages[]`)
  - `EbookConversionOptions` (`targetFormat`, optional `title`/`author` override, `pdfPageSize: 'a4' | 'letter'`, `pdfFontSize: 10 | 11 | 12 | 14`)
  - `EbookConversionProgress` (`stage`: `'reading' | 'parsing' | 'generating' | 'finalizing'`, `percent: 0..100`)
  - `EbookConversionResult` (`blob`, `fileName`, `mimeType`, `targetFormat`, `sizeBytes`, `durationMs`)
  - `EbookConversionError` (`code`: `'UNSUPPORTED_PAIR' | 'DRM_PROTECTED' | 'FILE_TOO_LARGE' | 'CANCELLED' | 'CONVERSION_FAILED'`)
- `src/app/features/settings/utils/converter-parsers.utils.ts` _(NEW, `< 350` lines)_:
  - Parse `.TXT`, `.MD`, `.HTML`, `.FB2`, `.EPUB`, `.CBZ`, and DRM-free `.MOBI`/`.AZW3`/`.KF8`/`.AZW` into `ConvertedDocument`.
  - Reuse existing `zip-archive.utils.ts` / `foliate-js/vendor/zip.js` for `.EPUB`/`.CBZ` and strict HTML sanitization (stripping `<script>`, `<iframe>`, `on*`, `javascript:`).
  - Enforce `MAX_CONVERTER_INPUT_BYTES = 100 * 1024 * 1024` and DRM rejection.
- `src/app/features/settings/utils/converter-writers.utils.ts` _(NEW, `< 350` lines)_:
  - `writeEpub3(doc: ConvertedDocument): Promise<Uint8Array>` — valid EPUB 3 archive (`mimetype` stored uncompressed first, `META-INF/container.xml`, `OEBPS/content.opf`, `OEBPS/nav.xhtml`, chapter `.xhtml` files, optional cover image).
  - `writeHtmlDocument(doc: ConvertedDocument): Uint8Array` — clean self-contained responsive HTML5 document with TOC links and typography CSS.
  - `writeMarkdownDocument(doc: ConvertedDocument): Uint8Array` — clean GitHub-flavored Markdown with `#` headings.
  - `writePlainTextDocument(doc: ConvertedDocument): Uint8Array` — clean UTF-8 plain text with chapter separators.
- `src/app/features/settings/utils/converter-pdf-writer.utils.ts` _(NEW, `< 350` lines)_:
  - Clean, CSP-safe, zero-`eval` pure-TypeScript PDF 1.4 writer (or lazy `pdf-lib` if needed for embedded JPEG/PNG + WinAnsi/UTF-8 text layout) supporting:
    - **Reflowable → PDF:** Paginated A4/Letter layout with margins, title page, chapter headings, wrapped paragraphs, and page numbers.
    - **CBZ → PDF:** One image per page sized cleanly to aspect ratio (JPEG/PNG embedding).
  - Strictly lazy-loaded inside the converter chunk; zero impact on initial bundle.
- `src/app/features/settings/workers/ebook-converter.worker.ts` _(NEW, `< 150` lines)_:
  - Dedicated Web Worker handling `convert` and `cancel` messages with `Transferable` `ArrayBuffer` input/output and throttled progress posts.
- `src/app/features/settings/services/ebook-converter.service.ts` _(NEW, `< 220` lines)_:
  - `@Injectable({ providedIn: 'root' })` lazy facade exposing `getSupportedTargets(format)`, `isConversionSupported(from, to)`, and `convert(file, options, callbacks)` using `ebook-converter.worker.ts` with automatic main-thread fallback when `Worker` is unavailable (e.g. Vitest/jsdom) and `AbortSignal` support.
- `tsconfig.worker.json` — ensure `src/app/features/settings/workers/ebook-converter.worker.ts` is included in worker type-checking (`npm run check`).

---

## Acceptance Criteria

1. `CONVERSION_MATRIX['pdf']` is strictly `[]` and attempting `pdf → epub` throws `EbookConversionError('UNSUPPORTED_PAIR')`.
2. Round-trip conversions work cleanly and produce valid, non-empty outputs:
   - `.TXT` → `.EPUB`, `.HTML`, `.MD`, `.PDF`
   - `.MD` → `.EPUB`, `.HTML`, `.TXT`, `.PDF`
   - `.HTML` → `.EPUB`, `.MD`, `.TXT`, `.PDF`
   - `.FB2` → `.EPUB`, `.HTML`, `.MD`, `.TXT`, `.PDF`
   - `.EPUB` → `.HTML`, `.MD`, `.TXT`, `.PDF`
   - `.CBZ` → `.PDF`
3. Generated `.EPUB` passes `foliate-js` `makeBook()` parsing (valid `mimetype`, `container.xml`, `content.opf`, `nav.xhtml`, chapters).
4. Generated `.PDF` starts with `%PDF-1.` and has valid page objects parseable by `pdfjs-dist` (or verified structure).
5. Cancellation via `AbortSignal` aborts cleanly with `EbookConversionError('CANCELLED')`, and files `> 100 MB` or DRM-protected files fail fast.
6. Unit tests cover the matrix, all parsers/writers, PDF generation, cancellation, error codes, and `EbookConverterService` fallback.
7. `npm run verify:quiet` passes with initial bundle `<= 985 kB`.
