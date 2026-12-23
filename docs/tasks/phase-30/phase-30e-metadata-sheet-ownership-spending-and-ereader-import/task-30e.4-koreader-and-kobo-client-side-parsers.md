# Task 30E.4: Client-Side KOReader (`.lua`/`.json`) & Kobo (`KoboReader.sqlite` Lazy WASM + Highlights) Parsers & Matching Engine

## Objective

Build the 100% client-side, `offlineMode`-safe parsing and fuzzy-matching engine for local **KOReader** (`.sdr/metadata.*.lua` and exported `.json` highlights) and **Kobo** (`KoboReader.sqlite` via lazy-loaded `sql.js` Web Worker + exported `.txt`/`.md`/`.json` highlights).

---

## Target Files & Line Pointers

- `src/app/features/settings/models/ereader-import.model.ts` (new) — Normalized types: `EreaderSourceKind` (`'koreader-lua' | 'koreader-json' | 'kobo-sqlite' | 'kobo-highlights'`), `EreaderImportedAnnotation`, `EreaderImportedBook`, `EreaderBookMatchCandidate`, `EreaderImportPreview`, `EreaderImportCommitOptions`.
- `src/app/features/settings/schemas/ereader-import.schema.ts` (new) — Zod v4 schemas with strict `.min()`/`.max()` bounds validating parsed eReader payloads before matching/commit.
- `src/app/features/settings/utils/koreader-parser.utils.ts` (new) — Pure TypeScript recursive-descent Lua table parser (zero `eval`/`new Function`, CSP-safe) for `.sdr/metadata.*.lua` + KOReader JSON highlights parser.
- `src/app/features/settings/utils/kobo-highlights-parser.utils.ts` (new) — Pure TypeScript parser for exported Kobo highlights (`.txt`, `.md`, `.json`).
- `src/app/features/settings/workers/kobo-sqlite.worker.ts` (new) — Dedicated Web Worker loading `sql.js` lazily from `assets/wasm/sql-wasm.wasm` to run read-only SQL queries on `KoboReader.sqlite` (`content` + `Bookmark` tables).
- `src/app/features/settings/services/kobo-sqlite-parser.service.ts` (new) — Angular service orchestrating `kobo-sqlite.worker.ts` with main-thread fallback, `<= 150 MB` file size guard, SQLite magic-header verification (`"SQLite format 3\0"`), and clean `Worker.terminate()` on completion/error.
- `src/app/features/settings/utils/ereader-matching.utils.ts` (new) — Fuzzy library matching (exact normalized ISBN → normalized title + author token similarity) and duplicate annotation detection against existing `ReadingAnnotation[]`.
- `package.json`, `angular.json`, `ngsw-config.json` — Add `sql.js` dependency, copy `sql-wasm.wasm` into static assets (never in initial JS bundle), and cache `assets/wasm/sql-wasm.wasm` for offline PWA support (mirroring existing `zxing_reader.wasm` setup).

---

## Implementation Requirements

1. **CSP-Safe KOReader Parser (`koreader-parser.utils.ts`):**
   - Parse KOReader's `return { ... }` Lua metadata tables safely via a bounded tokenizer + recursive-descent parser (max nesting depth `32`, max file size `10 MB`).
   - Extract: `doc_props.title`, `doc_props.authors`, `doc_props.identifiers` (ISBN if present), `percent_finished` (`0..1`), `doc_pages` / `pages`, `bookmarks` & `annotations` (`text`, `note`, `chapter`, `pageno`, `datetime`).
   - Also support KOReader's JSON highlight export format (`{ title, author, entries: [...] }`).
2. **Kobo `KoboReader.sqlite` Worker (`kobo-sqlite.worker.ts` & `kobo-sqlite-parser.service.ts`):**
   - Verify SQLite header bytes before instantiating WASM.
   - Dynamically `import('sql.js')` inside the worker only when a `.sqlite` file is selected — verify via `npm run build` that the initial production bundle size does NOT increase.
   - Query `content` (`ContentType = 6`, `Title`, `Attribution`, `ISBN`, `___PercentRead`, `ReadStatus`, `DateLastRead`) joined with `Bookmark` (`VolumeID`, `Text`, `Annotation`, `DateCreated`, `ChapterProgress`, `Hidden = 'false'`).
   - Gracefully handle schema variations across Kobo firmware versions (check `PRAGMA table_info(...)` before querying optional columns).
3. **Kobo Exported Highlights Parser (`kobo-highlights-parser.utils.ts`):**
   - Parse standard Kobo text/Markdown/JSON highlight exports into `EreaderImportedBook[]` with annotations (`type: 'quote'` when highlight text exists, `'note'` when note-only).
4. **Matching & Deduplication (`ereader-matching.utils.ts`):**
   - Match priority: (1) normalized ISBN-10/13 exact match, (2) normalized title + author match (`>= 0.85` score).
   - Default action: `'link'` when matched, `'create'` when unmatched.
   - Deduplicate annotations per book by normalized `(type + text + note)` fingerprint so re-importing the same device file produces `0` duplicate highlights.
5. **Tests:**
   - `koreader-parser.utils.spec.ts`: realistic `.lua` sidecar with nested tables, escaped UTF-8 strings, bookmarks/annotations, malformed input rejection, and `.json` export.
   - `kobo-highlights-parser.utils.spec.ts`: `.txt`, `.md`, and `.json` highlight exports.
   - `ereader-matching.utils.spec.ts`: ISBN match, fuzzy title/author match, unmatched creation, and duplicate annotation filtering.
   - `kobo-sqlite-parser.service.spec.ts`: magic-header guard, file-size cap, and parsed rows mapping.

---

## Acceptance Criteria

- Zero `eval`, zero `new Function`, zero network calls (`offlineMode`-safe), and zero initial bundle bloat (`sql.js` strictly lazy-loaded).
- KOReader `.lua`/`.json`, Kobo exported highlights, and Kobo `.sqlite` all normalize into Zod-validated `EreaderImportPreview`.
- Re-importing identical highlights yields 0 duplicates.
- `npm run test:file` on all new specs and `npm run verify:fast:quiet` pass.
