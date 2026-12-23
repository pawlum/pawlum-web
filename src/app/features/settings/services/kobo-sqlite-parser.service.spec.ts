import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EreaderImportError } from '../models/ereader-import.model';
import {
  assertValidKoboSqliteBytes,
  extractKoboBooksFromDatabase,
  hasSqliteMagicHeader,
  KOBO_SQLITE_MAX_FILE_BYTES,
  SqlJsDatabaseLike,
  SqlJsQueryResult,
} from '../utils/kobo-sqlite-mapper.utils';
import { KoboSqliteParserService, resolveKoboSqlWasmUrl } from './kobo-sqlite-parser.service';

function makeSqliteHeaderBytes(): Uint8Array {
  const bytes = new Uint8Array(64);
  const magic = 'SQLite format 3\0';
  for (let i = 0; i < magic.length; i++) {
    bytes[i] = magic.charCodeAt(i);
  }
  return bytes;
}

describe('kobo-sqlite-parser.service & mapper', () => {
  it('resolves sql-wasm.wasm against subpath baseURI', () => {
    expect(resolveKoboSqlWasmUrl('https://user.github.io/Pawlum/')).toBe(
      'https://user.github.io/Pawlum/assets/wasm/sql-wasm.wasm'
    );
    expect(resolveKoboSqlWasmUrl('')).toBe('/assets/wasm/sql-wasm.wasm');
  });

  it('rejects files without the SQLite 3 magic header', () => {
    const fakeBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]);
    expect(hasSqliteMagicHeader(fakeBytes)).toBe(false);
    expect(() => assertValidKoboSqliteBytes(fakeBytes)).toThrowError(EreaderImportError);
  });

  it('rejects files exceeding the 150 MB cap before loading WASM', async () => {
    const service = TestBed.configureTestingModule({}).inject(KoboSqliteParserService);
    const oversized = {
      byteLength: KOBO_SQLITE_MAX_FILE_BYTES + 1,
    } as unknown as Uint8Array;
    await expect(service.parseBytes(oversized, 'huge.sqlite')).rejects.toMatchObject({
      code: 'file-too-large',
    });
  });

  it('rejects invalid SQLite magic header via KoboSqliteParserService', async () => {
    const service = TestBed.configureTestingModule({}).inject(KoboSqliteParserService);
    const bad = new TextEncoder().encode('not a sqlite database');
    await expect(service.parseBytes(bad, 'fake.sqlite')).rejects.toMatchObject({
      code: 'invalid-sqlite-header',
    });
  });

  it('accepts valid SQLite 3 magic header', () => {
    expect(hasSqliteMagicHeader(makeSqliteHeaderBytes())).toBe(true);
    expect(() => assertValidKoboSqliteBytes(makeSqliteHeaderBytes())).not.toThrow();
  });

  it('maps content and Bookmark rows into EreaderImportedBook[] safely across schema versions', () => {
    const mockDb: SqlJsDatabaseLike = {
      exec(sql: string): SqlJsQueryResult[] {
        if (sql.includes('PRAGMA table_info("content")')) {
          return [
            {
              columns: ['cid', 'name'],
              values: [
                [0, 'ContentID'],
                [1, 'ContentType'],
                [2, 'Title'],
                [3, 'Attribution'],
                [4, 'ISBN'],
                [5, '___PercentRead'],
                [6, 'ReadStatus'],
                [7, 'DateLastRead'],
              ],
            },
          ];
        }
        if (sql.includes('PRAGMA table_info("Bookmark")')) {
          return [
            {
              columns: ['cid', 'name'],
              values: [
                [0, 'VolumeID'],
                [1, 'Text'],
                [2, 'Annotation'],
                [3, 'DateCreated'],
                [4, 'ChapterProgress'],
                [5, 'Hidden'],
              ],
            },
          ];
        }
        if (sql.includes('FROM content')) {
          return [
            {
              columns: [
                'ContentID',
                'Title',
                'Attribution',
                'ISBN',
                '___PercentRead',
                'ReadStatus',
                'DateLastRead',
              ],
              values: [
                [
                  'vol-1',
                  'Neuromancer',
                  'William Gibson',
                  '978-0-441-56959-5',
                  75,
                  1,
                  '2026-12-15T20:00:00Z',
                ],
                ['vol-2', 'Snow Crash', 'Neal Stephenson', null, 100, 2, '2026-11-10T18:00:00Z'],
              ],
            },
          ];
        }
        if (sql.includes('FROM Bookmark')) {
          return [
            {
              columns: [
                'VolumeID',
                'Text',
                'Annotation',
                'DateCreated',
                'ChapterProgress',
                'Hidden',
              ],
              values: [
                [
                  'vol-1',
                  'The sky above the port was the color of television.',
                  'Iconic cyberpunk opening',
                  '2026-12-10T12:00:00Z',
                  0.12,
                  'false',
                ],
                ['vol-1', null, 'Remember Case’s backstory', '2026-12-11T12:00:00Z', 0.25, 'false'],
              ],
            },
          ];
        }
        return [];
      },
      close(): void {
        // no-op
      },
    };

    const books = extractKoboBooksFromDatabase(mockDb, 'KoboReader.sqlite');
    expect(books).toHaveLength(2);
    expect(books[0]).toMatchObject({
      sourceKind: 'kobo-sqlite',
      title: 'Neuromancer',
      author: 'William Gibson',
      isbn: '9780441569595',
      percentFinished: 0.75,
      readStatus: 'reading',
      lastReadAt: '2026-12-15T20:00:00Z',
    });
    expect(books[0].annotations).toHaveLength(2);
    expect(books[0].annotations[0]).toMatchObject({
      type: 'quote',
      text: 'The sky above the port was the color of television.',
      note: 'Iconic cyberpunk opening',
      progressFraction: 0.12,
    });
    expect(books[0].annotations[1]).toMatchObject({
      type: 'note',
      text: '',
      note: 'Remember Case’s backstory',
    });
    expect(books[1].readStatus).toBe('completed');
    expect(books[1].percentFinished).toBe(1);
    expect(books[1].annotations).toHaveLength(0);
  });
});
