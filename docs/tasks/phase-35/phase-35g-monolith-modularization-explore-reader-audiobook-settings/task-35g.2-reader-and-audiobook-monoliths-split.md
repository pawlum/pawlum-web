# Task 35G.2 — Split Reader & Audiobook Monoliths (`<= 400` Lines)

## Objective

Decompose all 5 non-static `.ts` files `> 400` lines in `src/app/features/audiobook/` and `src/app/features/reader/` — led by `audiobook-player.service.ts` (`804` lines) — into cohesive modules `<= 400` lines each while keeping Media Session API, background playback, sleep timer, hybrid progress sync, EPUB/PDF rendering, and foliate XSS sanitization 100% intact.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                                    | Extracted Helper Module(s)                                                                                                                                                                                                                                                                                                                                                                                                                     |                                Target Lines |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------: |
| 1   | `src/app/features/audiobook/services/audiobook-player.service.ts` (`804`)               | Extract 2 focused pure/state modules: `src/app/features/audiobook/utils/audiobook-track-navigation.utils.ts` (multi-track absolute-time mapping, chapter index resolution, next/prev track & skip-boundary clamping, auto-rewind calculation) and `src/app/features/audiobook/utils/audiobook-bookmarks-sync.utils.ts` (timestamped bookmark CRUD/sorting, completion detection, `RatingReminder` & proportional `Book` progress sync helpers) | Service `<= 380`; utils `<= 240` & `<= 230` |
| 2   | `src/app/features/reader/utils/reflowable-document-adapter.utils.ts` (`533`)            | Split into `reflowable-text-markdown.utils.ts` (TXT/MD chapter splitting, Markdown-to-safe-XHTML serializer) and `reflowable-epub-builder.utils.ts` (in-memory EPUB container/OPF/NCX packaging for `foliate-js`) — keep `reflowable-document-adapter.utils.ts` as coordinator/re-export                                                                                                                                                       |                         Each `<= 270` lines |
| 3   | `src/app/features/reader/services/reader-persistence.service.ts` (`509`)                | Extract `src/app/features/reader/utils/reader-persistence-sync.utils.ts` (physical-page projection, completion/rating-reminder evaluation, reading-log delta flushing, bookmark persistence mapping)                                                                                                                                                                                                                                           |                         `<= 320` / `<= 230` |
| 4   | `src/app/features/reader/pages/reader-page/reader-page.ts` (`432`)                      | Extract `src/app/features/reader/utils/reader-page-actions.utils.ts` (selection-popover Quote/Note/Bookmark payload builders, shortcut dispatch map, hybrid audiobook sync prompt handlers)                                                                                                                                                                                                                                                    |                         `<= 320` / `<= 160` |
| 5   | `src/app/features/reader/components/pdf-reader-viewport/pdf-reader-viewport.ts` (`404`) | Extract `src/app/features/reader/utils/pdf-search-outline.utils.ts` (PDF outline/TOC tree flattening and page text search iterator helpers)                                                                                                                                                                                                                                                                                                    |                         `<= 310` / `<= 150` |

---

## Implementation Notes

- Keep `pdfjs-dist` strictly lazy-loaded (`await import('pdfjs-dist')`) so zero PDF bytes leak into `main.js`.
- Keep `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; ...">` and `foliate-sanitizer.utils.ts` untouched.
- Preserve `HTMLAudioElement` `preservesPitch = true`, `Media Session API` handlers, and `AUDIOBOOK_SESSION_CHANGE_EVENT` emission.

---

## Verification

- Verify all 5 target files & extracted files `<= 400` lines via `wc -l`.
- Run `npm run test:file` on `src/app/features/audiobook/` and `src/app/features/reader/` + `npm run verify:quiet`.
- Run Playwright E2E `phase-33b-audiobook-player-and-listen.spec.ts` and `phase-34a-extended-formats-and-pdf-reader.spec.ts`.
