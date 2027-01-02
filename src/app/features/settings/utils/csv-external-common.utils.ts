import { BookStatus } from '@domain/books/models/book.model';
import { deduplicateBookFormats } from '@domain/books/utils/book-format.utils';

export function generateFallbackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function slugifySeries(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getCell(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>,
  column: string
): string {
  const idx = headerIndex.get(column.toLowerCase());
  return idx !== undefined ? (row[idx] ?? '').trim() : '';
}

/**
 * Strips Goodreads Excel formula wrappers such as `="9780441172719"` or `=""`.
 */
export function stripExcelIsbnWrapper(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) return '';

  const excelMatch = /^="(.*)"$/.exec(cleaned);
  if (excelMatch) {
    cleaned = excelMatch[1].trim();
  } else if (cleaned.startsWith('=')) {
    cleaned = cleaned.slice(1).trim();
  }

  return cleaned.replace(/^"+|"+$/g, '').trim();
}

export function normalizeExternalDate(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const slashMatch = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(trimmed);
  if (slashMatch) {
    const [, year, month, day] = slashMatch;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  const isoDateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (isoDateMatch) {
    return isoDateMatch[1];
  }

  return undefined;
}

export function parsePositiveInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function parseExternalRating(raw: string, maxSourceScale: 5 | 10): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;

  if (maxSourceScale === 5 || parsed <= 5) {
    return Math.min(10, Math.round(parsed * 2 * 10) / 10);
  }
  return Math.min(10, Math.round(parsed * 10) / 10);
}

export function mapExternalFormat(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const tokens = trimmed.split(/[|;,/]/).map((token) => token.trim().toLowerCase());
  const mapped: string[] = [];

  for (const token of tokens) {
    if (!token) continue;
    if (
      token.includes('kindle') ||
      token.includes('ebook') ||
      token.includes('e-book') ||
      token.includes('digital') ||
      token.includes('epub') ||
      token.includes('mobi') ||
      token.includes('azw') ||
      token.includes('kfx') ||
      token.includes('pdf') ||
      token.includes('nook')
    ) {
      mapped.push('Ebook');
    } else if (
      token.includes('audio') ||
      token.includes('audible') ||
      token.includes('mp3') ||
      token.includes('m4b')
    ) {
      mapped.push('Audiolibro');
    } else if (
      token.includes('paperback') ||
      token.includes('hardcover') ||
      token.includes('hardback') ||
      token.includes('mass market') ||
      token.includes('print') ||
      token.includes('physical') ||
      token.includes('físico') ||
      token.includes('fisico') ||
      token.includes('tapa')
    ) {
      mapped.push('Físico');
    }
  }

  return deduplicateBookFormats(mapped);
}

export function mapExternalStatus(raw: string): BookStatus {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'read' || normalized === 'completed') return 'completed';
  if (normalized === 'currently-reading' || normalized === 'reading') return 'reading';
  if (normalized === 'did-not-finish' || normalized === 'dnf' || normalized === 'abandoned') {
    return 'abandoned';
  }
  if (normalized === 'discarded') return 'discarded';
  return 'pending';
}

export function stripBasicHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractCalibreIsbn(isbnCell: string, identifiersCell: string): string | undefined {
  const direct = stripExcelIsbnWrapper(isbnCell);
  if (direct) return direct;

  if (!identifiersCell) return undefined;
  const match = /(?:^|,)\s*isbn:([^,\s]+)/i.exec(identifiersCell);
  return match ? match[1].trim() : undefined;
}
