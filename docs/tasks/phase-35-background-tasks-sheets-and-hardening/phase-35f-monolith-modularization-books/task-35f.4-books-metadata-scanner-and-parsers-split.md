# Task 35F.4 — Split Books Metadata, Scanner, Quote Export & Binary Parsers (`<= 400` Lines)

## Objective

Decompose the remaining 7 non-static `.ts` files `> 400` lines in `src/app/features/books/` (metadata waterfall, camera/ISBN scanner, PNG quote card renderer, MP4 audio parser, Open Library schema, eBook metadata merge) into clean modules `<= 400` lines each.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                          | Extracted Helper Module(s)                                                                                                                                                            |        Target Lines |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: |
| 1   | `src/app/features/books/services/book-metadata.service.ts` (`598`)            | `src/app/features/books/utils/book-metadata-cache.utils.ts` (session + IndexedDB `metadataCache` key/TTL helpers, progressive stream merge/dedup accumulator)                         | `<= 360` / `<= 270` |
| 2   | `src/app/features/books/services/camera-stream.service.ts` (`551`)            | `src/app/features/books/utils/camera-constraints.utils.ts` (media track constraint builders, torch/zoom capability probing, error normalization)                                      | `<= 340` / `<= 250` |
| 3   | `src/app/features/books/components/form/isbn-scanner/isbn-scanner.ts` (`488`) | `src/app/features/books/components/form/isbn-scanner/isbn-scanner-loop.utils.ts` (frame capture, decode throttling, haptic/beep feedback & status message helpers)                    | `<= 330` / `<= 200` |
| 4   | `src/app/features/books/utils/quote-card-export.utils.ts` (`535`)             | `src/app/features/books/utils/quote-card-themes.utils.ts` (4 visual theme palettes, 3 aspect-ratio geometry specs, Canvas rounded/typography primitives separated from card renderer) | `<= 310` / `<= 260` |
| 5   | `src/app/features/books/utils/audio-mp4-parser.utils.ts` (`458`)              | `src/app/features/books/utils/audio-mp4-atoms.utils.ts` (low-level ISO BMFF atom traversal & `ilst`/`chpl` binary readers separated from metadata/chapter mapper)                     | `<= 260` / `<= 240` |
| 6   | `src/app/features/books/schemas/metadata/open-library.schema.ts` (`433`)      | `src/app/features/books/schemas/metadata/open-library-mapper.utils.ts` (pure response-to-`BookMetadataCandidate` mappers separated from Zod schemas)                                  | `<= 230` / `<= 240` |
| 7   | `src/app/features/books/utils/ebook-metadata-merge.utils.ts` (`422`)          | `src/app/features/books/utils/ebook-metadata-diff.utils.ts` (field-by-field merge policy resolver separated from candidate preview builders)                                          | `<= 250` / `<= 210` |

---

## Implementation Notes

- Preserve all `offlineMode()` guards, `AbortSignal` propagation, tiered timeouts (`4500ms`/`3500ms`), and `import * as z from 'zod'` in every schema file.
- Re-export any public symbols from original files so zero imports break.

---

## Verification

- Verify all 7 target files and all extracted files are strictly `<= 400` lines via `wc -l`.
- Run `npm run test:file` on all 7 affected specs + `npm run verify:quiet`.
