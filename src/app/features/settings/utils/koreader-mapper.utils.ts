import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  EreaderImportedAnnotation,
  EreaderImportedBook,
  EreaderImportError,
} from '../models/ereader-import.model';
import { assertSizeWithinLimit, parseLuaTable } from './koreader-lua-table.utils';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asPositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= 100_000 ? rounded : undefined;
}

function extractIsbnFromText(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const direct = normalizeIsbn(raw);
  if (direct) return direct;
  const matches = raw.match(/(?:97[89][-\s]?\d(?:[-\s]?\d){9}|\b\d[-\s]?\d{8}[-\s]?[\dXx]\b)/g);
  if (!matches) return undefined;
  for (const candidate of matches) {
    const normalized = normalizeIsbn(candidate);
    if (normalized) return normalized;
  }
  return undefined;
}

function cleanTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[/\\]/, '');
  const stripped = base
    .replace(/^metadata\./i, '')
    .replace(/(?:\.(?:lua|sdr|json|epub|pdf|mobi|azw3|fb2|cbz|cbr))+$/gi, '')
    .replace(/[_]+/g, ' ')
    .trim();
  return stripped || 'Untitled';
}

function toAnnotation(entry: unknown): EreaderImportedAnnotation | null {
  const rec = asRecord(entry);
  if (!rec) return null;
  const text = asString(rec['text']) ?? asString(rec['highlight']) ?? '';
  const note = asString(rec['note']);
  const chapter = asString(rec['chapter']);
  const pageNumber = asPositiveInt(rec['pageno'] ?? rec['page']);
  const createdAt = asString(rec['datetime'] ?? rec['time'] ?? rec['date']);

  if (!text && !note) {
    if (pageNumber || chapter) {
      return {
        type: 'bookmark',
        text: chapter ? `Bookmark — ${chapter}` : `Bookmark (p. ${pageNumber})`,
        ...(chapter ? { chapter } : {}),
        ...(pageNumber ? { pageNumber } : {}),
        ...(createdAt ? { createdAt } : {}),
      };
    }
    return null;
  }

  return {
    type: text ? 'quote' : 'note',
    text: text.slice(0, 20_000),
    ...(note ? { note: note.slice(0, 10_000) } : {}),
    ...(chapter ? { chapter: chapter.slice(0, 500) } : {}),
    ...(pageNumber ? { pageNumber } : {}),
    ...(createdAt ? { createdAt: createdAt.slice(0, 100) } : {}),
  };
}

function collectAnnotations(raw: unknown): EreaderImportedAnnotation[] {
  if (Array.isArray(raw)) {
    return raw.map(toAnnotation).filter((item): item is EreaderImportedAnnotation => item !== null);
  }
  const rec = asRecord(raw);
  if (!rec) return [];
  const results: EreaderImportedAnnotation[] = [];
  for (const value of Object.values(rec)) {
    if (Array.isArray(value)) {
      for (const nested of value) {
        const mapped = toAnnotation(nested);
        if (mapped) results.push(mapped);
      }
    } else {
      const mapped = toAnnotation(value);
      if (mapped) results.push(mapped);
    }
  }
  return results;
}

/**
 * Parses a KOReader `.sdr/metadata.*.lua` sidecar file into a normalized `EreaderImportedBook`.
 */
export function parseKoreaderLua(source: string, fileName: string): EreaderImportedBook {
  const root = parseLuaTable(source);
  const docProps = asRecord(root['doc_props']);
  const stats = asRecord(root['stats']);
  const summary = asRecord(root['summary']);

  const title =
    asString(docProps?.['title']) ?? asString(stats?.['title']) ?? cleanTitleFromFileName(fileName);
  const author =
    asString(docProps?.['authors']) ??
    asString(docProps?.['author']) ??
    asString(stats?.['authors']) ??
    '';
  const isbn = extractIsbnFromText(asString(docProps?.['identifiers']));

  const totalPages = asPositiveInt(root['doc_pages'] ?? root['pages'] ?? stats?.['pages']);

  const rawPercent = root['percent_finished'];
  const percentFinished =
    typeof rawPercent === 'number' && Number.isFinite(rawPercent)
      ? Math.max(0, Math.min(1, rawPercent))
      : undefined;

  const currentPage =
    totalPages !== undefined && percentFinished !== undefined
      ? Math.round(totalPages * percentFinished)
      : undefined;

  const readStatus =
    summary?.['status'] === 'complete' || percentFinished === 1
      ? 'completed'
      : percentFinished !== undefined && percentFinished > 0
        ? 'reading'
        : undefined;

  const lastReadAt = asString(summary?.['modified']);
  const annotations = [
    ...collectAnnotations(root['bookmarks']),
    ...collectAnnotations(root['annotations']),
  ];

  return {
    sourceKind: 'koreader-lua',
    sourceFileName: fileName,
    title: title.slice(0, 500),
    author: author.slice(0, 500),
    ...(isbn ? { isbn } : {}),
    ...(totalPages !== undefined ? { totalPages } : {}),
    ...(currentPage !== undefined ? { currentPage } : {}),
    ...(percentFinished !== undefined ? { percentFinished } : {}),
    ...(readStatus ? { readStatus } : {}),
    ...(lastReadAt ? { lastReadAt } : {}),
    annotations,
  };
}

/**
 * Parses a KOReader exported JSON highlight file (`{ title, author, entries: [...] }`).
 */
export function parseKoreaderJson(source: string, fileName: string): EreaderImportedBook[] {
  assertSizeWithinLimit(source);
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new EreaderImportError('malformed-input', 'Invalid JSON in KOReader highlight export.');
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  const books: EreaderImportedBook[] = [];

  for (const item of list) {
    const rec = asRecord(item);
    if (!rec) continue;
    const title = asString(rec['title']) ?? cleanTitleFromFileName(fileName);
    const author = asString(rec['author']) ?? asString(rec['authors']) ?? '';
    const isbn = extractIsbnFromText(asString(rec['isbn']) ?? asString(rec['identifiers']));
    const entries = collectAnnotations(rec['entries'] ?? rec['highlights'] ?? rec['annotations']);

    books.push({
      sourceKind: 'koreader-json',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      ...(isbn ? { isbn } : {}),
      annotations: entries,
    });
  }

  if (books.length === 0) {
    throw new EreaderImportError('malformed-input', 'No valid KOReader entries found in JSON.');
  }

  return books;
}
