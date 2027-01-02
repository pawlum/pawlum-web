# Task 33A.2 — Lazy Audio Metadata & Chapter Extractor, Attach Modal & Catalog/Detail Integration

- **Phase:** 33A (Audiobook Storage, Metadata Extractor, Attach UI, Portability & Settings)
- **Status:** Pending
- **Recommended Model:** Gemini 4 Neon (Medium) — Binary tag/chapter parsing (ID3v2, MP4 `chpl`/`ilst`), quota UX, and responsive modal/card integration.

---

## Objective

Build a 100% client-side, lazy-loaded audio metadata and chapter extractor supporting `MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, and `FLAC` (single-file and multi-file chapter bundles), create `<app-audiobook-attach-modal>` with pre-flight storage quota feedback and track reordering, and integrate audiobook attachment controls and catalog badges into `BookDetailModal`, `BookEditModal`, and catalog cards.

---

## Target Files & Line Pointers

- **New Extractor Service & Parsers:**
  - `src/app/features/books/utils/audio-tag-parser.utils.ts` (+ `.spec.ts`) — Pure client-side binary parser (zero heavy runtime bloat, CSP-safe, no `'unsafe-eval'`) parsing:
    - MP4/M4B/M4A boxes (`moov` → `udta`/`meta`/`ilst` for title, artist/narrator, album, `covr` cover image; `chpl` Nero chapters & QuickTime text chapter tracks).
    - ID3v2 (`TIT2`, `TPE1`, `TPE2`, `TALB`, `APIC`, `CHAP` frames) for MP3.
    - Duration probing via `HTMLAudioElement` (`loadedmetadata`) with safe timeout & `URL.revokeObjectURL` cleanup.
  - `src/app/features/books/services/audiobook-metadata-extractor.service.ts` (+ `.spec.ts`) — Validates extensions/MIME types, extracts single-file or multi-file chapter metadata, natural-sorts multi-track filenames (`01`, `02`, `10`), and compresses embedded cover art via `ImageOptimizerService`.
- **New Attach Modal (`@defer`):**
  - `src/app/features/books/components/modals/audiobook-attach-modal/audiobook-attach-modal.{ts,html}` (+ `.spec.ts`) — Drag-and-drop / multi-file picker, storage quota pre-flight meter (`navigator.storage.estimate()`), reorderable track list (up/down buttons `>= 44×44px` + keyboard accessible), narrator/duration/chapter count preview, optional metadata merge checkboxes (respecting physical `totalPages`), and confirm/save action.
- **Modified Book UI & Icons:**
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}` — Add Audiobook attachment card (attach / replace / delete audio only, showing duration, narrator, format, track/chapter count, and symmetric `grid-cols-2 min-h-[44px]` mobile buttons down to `320px`). Note: the **"Listen"** CTA navigating to `/listen/:id` will be added in Phase 33B.2 once the route exists.
  - `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.{ts,html}` — Add symmetric linked Audiobook controls matching the eBook attachment card layout.
  - `src/app/features/books/components/cards/{book-grid-card,book-detailed-card,book-compact-row}/` — Display subtle Headphones badge (`LucideHeadphones`) when `book.audiobook` is present (with `isolate` stacking safety).
  - `src/app/core/icons/lucide-icons.ts` — Register audio icons (`LucideHeadphones`, `LucidePlay`, `LucidePause`, `LucideSkipBack`, `LucideSkipForward`, `LucideRotateCcw`, `LucideRotateCw`, `LucideMoon`, `LucideBookmarkPlus`, `LucideVolume2`, `LucideVolumeX`, `LucideListMusic`, `LucideGauge`).
  - `src/app/core/i18n/` — Add bilingual `es` + lazy `en` keys (`*.en.i18n.ts`) for audiobook attachment, quota warnings, and errors.

---

## Requirements & Invariants

1. **Lazy Loading:** Metadata extractor utilities MUST NOT bloat the initial main bundle; load dynamically or inside the `@defer` attach modal.
2. **CSP & Offline Compliance:** 100% client-side `ArrayBuffer`/`Blob` parsing; zero external network requests.
3. **Form A11y & Touch Ergonomics:** Every `<input>` has `id`/`name`; touch targets `>= 44×44px`; `0px` horizontal overflow down to `320px`; gate any modal text autofocus with `shouldAutofocusTextInput()`.
4. **Physical Page Integrity:** Attaching an audiobook MUST NEVER overwrite an existing user-entered physical `Book.totalPages`.

---

## Verification

- Unit/component tests: `audio-tag-parser.utils.spec.ts`, `audiobook-metadata-extractor.service.spec.ts`, `audiobook-attach-modal.spec.ts`.
- Run `npm run verify:quiet` before committing.
