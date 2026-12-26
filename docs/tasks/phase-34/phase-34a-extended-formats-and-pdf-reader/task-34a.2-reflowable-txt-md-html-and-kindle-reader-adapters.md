# Task 34A.2: Reflowable `.TXT`/`.MD`/`.HTML` & Kindle `.KF8`/`.AZW` Reader Adapters

## Objective

Enable seamless reading of **`.TXT`**, **`.MD`**, **`.HTML`/`.HTM`**, and **`.KF8`/`.AZW`** inside `/reader/:id` by adapting text/Markdown/HTML files into sanitized in-memory EPUB/XHTML documents consumable by `foliate-js`, so they automatically inherit **100% of Pawlum's reader features** (5 themes, 4 fonts, typography controls, paginated/scroll modes, TOC from headings, full-text search, quote/note/bookmark selection popover, CFI persistence, tap zones, and session tracking).

---

## Target Files & Line Pointers

- `src/app/features/reader/utils/reflowable-document-adapter.utils.ts` _(NEW, `< 320` lines)_:
  - Pure client-side builder that converts a `.TXT`, `.MD`, or `.HTML`/`.HTM` `Blob`/`File` into a valid, minimal **in-memory EPUB 3 `File`** (using the existing `zip-archive.utils.ts` or `foliate-js/vendor/zip.js` uncompressed/stored ZIP writer — zero new dependencies!).
  - **`.TXT`:** Preserves paragraphs (`\n\n`), detects simple chapter headings (e.g., `Chapter N`, `Capítulo N`, `Part N`, `Parte N`, or Markdown-like separators) to split into clean XHTML sections + nav TOC; falls back to chunked ~25 KB sections for huge plain-text files so `foliate-js` pagination stays fast.
  - **`.MD`:** Converts Markdown (`#`–`######`, paragraphs, bold/italic, inline code, fenced code blocks, blockquotes, ordered/unordered lists, horizontal rules, safe `https://` links) into semantic XHTML chapters split on top-level `#`/`##` headings with automatic hierarchical TOC. Strips raw `<script>` / `on*=` attributes.
  - **`.HTML`/`.HTM`:** Sanitizes via `DOMParser` (stripping `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, inline `on*` handlers, `javascript:` URLs), extracts `<h1>`/`<h2>`/`<h3>` into a hierarchical nav TOC, and wraps content in clean XHTML with `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`.
- `src/app/features/reader/utils/foliate-view-helpers.utils.ts` — update `normalizeEbookFile()` so:
  - `.kf8` / `.azw` files normalize cleanly for `foliate-js`'s `mobi.js` parser (ensuring proper `.azw3`/`.mobi` filename hint if `foliate-js` checks extension).
  - `.txt` / `.md` / `.html` files are passed through `adaptReflowableDocumentToEpubFile()` before `makeBook()`.
- `src/app/features/reader/utils/foliate-mount.utils.ts` (`L35-L85`) — `await` the async normalization/adaptation step cleanly while respecting stale-sequence cancellation (`p.isCurrentSeq(p.seq)`).
- `src/app/features/books/services/ebook-metadata-extractor.service.ts` — verify `.kf8` and `.azw` DRM detection and metadata extraction match `.azw3`/`.mobi`.

---

## Acceptance Criteria

1. Opening a `.TXT`, `.MD`, `.HTML`, `.KF8`, or `.AZW` eBook in `/reader/:id` renders cleanly with full support for themes, fonts, font size, margins, paginated/scroll modes, TOC drawer, in-book search, selection popover (Quote/Note/Bookmark), CFI restore on reload, and session tracking.
2. Malicious `<script>alert(1)</script>`, `<img onerror=...>`, and `javascript:` links inside `.HTML` or `.MD` files are strictly stripped before reaching `foliate-js` iframes.
3. Large `.TXT` files (e.g., 1 MB+ novel) split into sections so initial render and page turns remain snappy.
4. Unit tests cover `.TXT` chapter splitting & fallback chunking, `.MD` → XHTML + TOC conversion, `.HTML` XSS sanitization + TOC extraction, and `.KF8`/`.AZW` normalization.
5. Run `npm run verify:quiet` — must pass with zero warnings/errors.
