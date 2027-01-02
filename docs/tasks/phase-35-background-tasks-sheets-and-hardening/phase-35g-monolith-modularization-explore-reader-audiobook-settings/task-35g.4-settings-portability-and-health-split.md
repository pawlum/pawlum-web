# Task 35G.4 — Split Settings Portability, Backup, CSV, ZIP & Data Health (`<= 400` Lines)

## Objective

Decompose 7 large Settings persistence/portability/health `.ts` files (`backup.schema.ts`, `data-portability.service.ts`, `backup-merge.utils.ts`, `csv-external-presets.utils.ts`, `zip-archive.utils.ts`, `data-health.service.ts`, `data-health-analyzers.utils.ts`) into cohesive, well-typed modules strictly `<= 400` lines each while maintaining 100% ACID transactional safety, ZIP/CSV security guards, and schema bounds.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                     | Extracted Helper Module(s)                                                                                                                                                                                                                                                         |        Target Lines |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: |
| 1   | `src/app/features/settings/schemas/backup.schema.ts` (`688`)             | Split into `backup-preferences.schema.ts` (`BackupPreferencesSchema` & legacy preference migrations) and `backup-payload.schema.ts` (`FullBackupPayloadSchema`, `EncryptedBackupEnvelopeSchema`, `MAX_BACKUP_RECORDS` caps) — keep `backup.schema.ts` as clean re-export facade    | Each `<= 280` lines |
| 2   | `src/app/features/settings/services/data-portability.service.ts` (`599`) | Move remaining ZIP/encrypted export orchestration & staged binary rollback helpers into existing `data-portability-export.utils.ts` and `data-portability-import-runner.utils.ts` (keep `DataPortabilityService` as thin `@Injectable` facade `<= 360` lines)                      |      `<= 360` lines |
| 3   | `src/app/features/settings/utils/backup-merge.utils.ts` (`558`)          | Split into `backup-merge-books.utils.ts` (ISBN/title+author dedup, field-level book merge, cover/eBook/audiobook metadata reconciliation) and `backup-merge-relations.utils.ts` (reading logs, annotations & series metadata dedup/merge) — re-export from `backup-merge.utils.ts` | Each `<= 300` lines |
| 4   | `src/app/features/settings/utils/csv-external-presets.utils.ts` (`547`)  | Split into `csv-goodreads.utils.ts` (Goodreads import + RFC 4180 export with formula neutralization) and `csv-storygraph-calibre.utils.ts` (StoryGraph & Calibre detection + lossless row mappers) — keep `csv-external-presets.utils.ts` as detector/re-export facade             | Each `<= 260` lines |
| 5   | `src/app/features/settings/utils/zip-archive.utils.ts` (`449`)           | Split into `zip-archive-writer.utils.ts` (CRC-32 table + ZIP entry serialization) and `zip-archive-reader.utils.ts` (bounded inflate with `reader.cancel()`, path-traversal/null-byte/entry-cap validation) — re-export from `zip-archive.utils.ts`                                | Each `<= 250` lines |
| 6   | `src/app/features/settings/services/data-health.service.ts` (`586`)      | Extract `src/app/features/settings/utils/data-health-autofix.utils.ts` (single-transaction batch repair plan builders for temporal anomalies, progress mismatches, fragmented sagas, orphan covers/eBooks/audiobooks/annotations)                                                  | `<= 340` / `<= 280` |
| 7   | `src/app/features/settings/utils/data-health-analyzers.utils.ts` (`593`) | Split into `data-health-book-analyzers.utils.ts` (temporal/progress/duplicate/missing-field checks) and `data-health-storage-analyzers.utils.ts` (fragmented saga & binary/annotation orphan analyzers) — re-export from `data-health-analyzers.utils.ts`                          | Each `<= 310` lines |

---

## Implementation Notes

- Preserve `import * as z from 'zod'` and `z.config({ jitless: true })` compatibility in all split schema files.
- Keep `portability.worker.ts` bundling cleanly (`tsc --noEmit -p tsconfig.worker.json`) — ensure zero Angular/DOM imports enter pure `zip-archive-*` or `csv-*` utils!

---

## Verification

- Verify all 7 target files & extracted files `<= 400` lines via `wc -l`.
- Run `npm run test:file` on `backup`, `data-portability`, `csv-external-presets`, `zip-archive`, and `data-health` specs + `npm run verify:quiet`.
