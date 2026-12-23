import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  EreaderImportedAnnotation,
  EreaderImportedBook,
  EreaderImportError,
} from '../models/ereader-import.model';

export const KOBO_SQLITE_MAX_FILE_BYTES = 150 * 1024 * 1024;

/** Exact 16-byte header required at offset 0 of every valid SQLite 3 database file. */
const SQLITE_MAGIC_BYTES = new Uint8Array([
  0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00,
]);

export interface SqlJsQueryResult {
  columns: string[];
  values: unknown[][];
}

export interface SqlJsDatabaseLike {
  exec(sql: string): SqlJsQueryResult[];
  close(): void;
}

/**
 * Verifies that `bytes` starts with the standard `"SQLite format 3\0"` magic header.
 */
export function hasSqliteMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < SQLITE_MAGIC_BYTES.byteLength) {
    return false;
  }
  for (let i = 0; i < SQLITE_MAGIC_BYTES.byteLength; i++) {
    if (bytes[i] !== SQLITE_MAGIC_BYTES[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Validates size limit (`<= 150 MB`) and SQLite magic header before initializing WASM.
 */
export function assertValidKoboSqliteBytes(bytes: Uint8Array): void {
  if (bytes.byteLength > KOBO_SQLITE_MAX_FILE_BYTES) {
    throw new EreaderImportError(
      'file-too-large',
      `Kobo SQLite database exceeds maximum supported size of ${KOBO_SQLITE_MAX_FILE_BYTES} bytes.`
    );
  }
  if (!hasSqliteMagicHeader(bytes)) {
    throw new EreaderImportError(
      'invalid-sqlite-header',
      'Selected file is not a valid SQLite 3 database.'
    );
  }
}

function getTableColumns(db: SqlJsDatabaseLike, tableName: string): Set<string> {
  const safeName = tableName.replace(/[^a-zA-Z0-9_]/g, '');
  const results = db.exec(`PRAGMA table_info("${safeName}");`);
  const cols = new Set<string>();
  const first = results[0];
  if (!first) return cols;
  const nameIdx = first.columns.indexOf('name');
  if (nameIdx === -1) return cols;
  for (const row of first.values) {
    const val = row[nameIdx];
    if (typeof val === 'string') {
      cols.add(val);
    }
  }
  return cols;
}

function rowsToRecords(result: SqlJsQueryResult | undefined): Record<string, unknown>[] {
  if (!result) return [];
  return result.values.map((row) => {
    const rec: Record<string, unknown> = {};
    for (let i = 0; i < result.columns.length; i++) {
      rec[result.columns[i]] = row[i];
    }
    return rec;
  });
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function mapKoboReadStatus(
  readStatusRaw: unknown,
  percentFinished: number | undefined
): 'pending' | 'reading' | 'completed' | undefined {
  const statusNum = typeof readStatusRaw === 'number' ? readStatusRaw : Number(readStatusRaw);
  if (Number.isFinite(statusNum)) {
    if (statusNum === 2) return 'completed';
    if (statusNum === 1) return 'reading';
    if (statusNum === 0) return 'pending';
  }
  if (percentFinished === 1) return 'completed';
  if (percentFinished !== undefined && percentFinished > 0) return 'reading';
  return undefined;
}

/**
 * Extracts normalized books and bookmarks/highlights from an open Kobo `KoboReader.sqlite`
 * database, probing optional columns via `PRAGMA table_info(...)` for cross-firmware safety.
 */
export function extractKoboBooksFromDatabase(
  db: SqlJsDatabaseLike,
  fileName: string
): EreaderImportedBook[] {
  const contentCols = getTableColumns(db, 'content');
  if (!contentCols.has('ContentID') || !contentCols.has('Title')) {
    throw new EreaderImportError(
      'unsupported-schema',
      'Database does not contain a compatible Kobo "content" table.'
    );
  }

  const selectCols = ['ContentID', 'Title'];
  for (const col of ['Attribution', 'ISBN', '___PercentRead', 'ReadStatus', 'DateLastRead']) {
    if (contentCols.has(col)) {
      selectCols.push(col);
    }
  }

  const whereClause = contentCols.has('ContentType') ? ' WHERE ContentType = 6' : '';
  const contentResult = db.exec(`SELECT ${selectCols.join(', ')} FROM content${whereClause};`);
  const contentRows = rowsToRecords(contentResult[0]);

  const annotationsByVolume = new Map<string, EreaderImportedAnnotation[]>();
  const bookmarkCols = getTableColumns(db, 'Bookmark');

  if (
    bookmarkCols.has('VolumeID') &&
    (bookmarkCols.has('Text') || bookmarkCols.has('Annotation'))
  ) {
    const bmSelect = ['VolumeID'];
    for (const col of ['Text', 'Annotation', 'DateCreated', 'ChapterProgress', 'Hidden']) {
      if (bookmarkCols.has(col)) {
        bmSelect.push(col);
      }
    }

    const bmWhere = bookmarkCols.has('Hidden')
      ? " WHERE Hidden = 'false' OR Hidden = 0 OR Hidden IS NULL"
      : '';
    const bmResult = db.exec(`SELECT ${bmSelect.join(', ')} FROM Bookmark${bmWhere};`);
    const bmRows = rowsToRecords(bmResult[0]);

    for (const row of bmRows) {
      const volumeId = asNonEmptyString(row['VolumeID']);
      if (!volumeId) continue;
      const text = asNonEmptyString(row['Text']) ?? '';
      const note = asNonEmptyString(row['Annotation']);
      if (!text && !note) continue;

      const rawProgress = row['ChapterProgress'];
      const progressNum = typeof rawProgress === 'number' ? rawProgress : Number(rawProgress);
      const progressFraction =
        Number.isFinite(progressNum) && progressNum >= 0 && progressNum <= 1
          ? progressNum
          : undefined;
      const createdAt = asNonEmptyString(row['DateCreated']);

      const annotation: EreaderImportedAnnotation = {
        type: text ? 'quote' : 'note',
        text: text.slice(0, 20_000),
        ...(note ? { note: note.slice(0, 10_000) } : {}),
        ...(progressFraction !== undefined ? { progressFraction } : {}),
        ...(createdAt ? { createdAt: createdAt.slice(0, 100) } : {}),
      };

      const existing = annotationsByVolume.get(volumeId);
      if (existing) {
        existing.push(annotation);
      } else {
        annotationsByVolume.set(volumeId, [annotation]);
      }
    }
  }

  const books: EreaderImportedBook[] = [];
  for (const row of contentRows) {
    const contentId = asNonEmptyString(row['ContentID']);
    const title = asNonEmptyString(row['Title']);
    if (!contentId || !title) continue;

    const author = asNonEmptyString(row['Attribution']) ?? '';
    const rawIsbn = asNonEmptyString(row['ISBN']);
    const isbn = rawIsbn ? (normalizeIsbn(rawIsbn) ?? undefined) : undefined;

    const rawPercent = row['___PercentRead'];
    const percentNum = typeof rawPercent === 'number' ? rawPercent : Number(rawPercent);
    const percentFinished =
      Number.isFinite(percentNum) && percentNum >= 0
        ? Math.max(0, Math.min(1, percentNum > 1 ? percentNum / 100 : percentNum))
        : undefined;

    const readStatus = mapKoboReadStatus(row['ReadStatus'], percentFinished);
    const lastReadAt = asNonEmptyString(row['DateLastRead']);
    const annotations = annotationsByVolume.get(contentId) ?? [];

    books.push({
      sourceKind: 'kobo-sqlite',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      ...(isbn ? { isbn } : {}),
      ...(percentFinished !== undefined ? { percentFinished } : {}),
      ...(readStatus ? { readStatus } : {}),
      ...(lastReadAt ? { lastReadAt: lastReadAt.slice(0, 100) } : {}),
      annotations,
    });
  }

  return books;
}
