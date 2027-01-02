import { BookStatus } from '@domain/books/models/book.model';
import {
  normalizeGenreList,
  normalizeShelfList,
  parseRawGenreInput,
} from '@domain/books/utils/tag-normalization.utils';
import {
  MIN_HISTORICAL_PUBLICATION_YEAR,
  getMaxAllowedYear,
  sanitizeFutureIsoDate,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';

const STATUS_ALIAS_MAP: Record<string, BookStatus> = {
  pending: 'pending',
  pendiente: 'pending',
  'por leer': 'pending',
  'to-read': 'pending',
  'to read': 'pending',
  unread: 'pending',
  reading: 'reading',
  leyendo: 'reading',
  'en lectura': 'reading',
  'currently-reading': 'reading',
  'currently reading': 'reading',
  completed: 'completed',
  completado: 'completed',
  terminado: 'completed',
  finished: 'completed',
  leido: 'completed',
  leído: 'completed',
  read: 'completed',
  abandoned: 'abandoned',
  abandonado: 'abandoned',
  dropped: 'abandoned',
  dnf: 'abandoned',
  discarded: 'discarded',
  descartado: 'discarded',
  vetoed: 'discarded',
  vetado: 'discarded',
  skipped: 'discarded',
  omitido: 'discarded',
};

function generateFallbackUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function normalizeStatusValue(value: unknown): BookStatus {
  if (typeof value !== 'string') {
    return 'pending';
  }
  const normalized = value.trim().toLowerCase();
  return STATUS_ALIAS_MAP[normalized] ?? 'pending';
}

function cleanOptionalFields(normalized: Record<string, unknown>): void {
  const nullableStringFields = [
    'isbn',
    'asin',
    'language',
    'publisher',
    'literaryCategory',
    'ownershipStatus',
    'purchaseCurrency',
    'purchaseDate',
    'coverUrl',
    'startDate',
    'endDate',
    'notes',
    'discardReason',
  ] as const;

  for (const field of nullableStringFields) {
    const val = normalized[field];
    if (val === null || (typeof val === 'string' && val.trim() === '')) {
      delete normalized[field];
    }
  }

  if (normalized['series'] === null) {
    delete normalized['series'];
  }
  if (normalized['seriesInfo'] === null) {
    delete normalized['seriesInfo'];
  }
  if (normalized['format'] === null || normalized['format'] === '') {
    delete normalized['format'];
  }
  if (normalized['formats'] === null) {
    delete normalized['formats'];
  }
  if (normalized['shelves'] === null) {
    delete normalized['shelves'];
  }
  if (normalized['loan'] === null) {
    delete normalized['loan'];
  }
  if (normalized['readHistory'] === null) {
    delete normalized['readHistory'];
  }
  if (normalized['translators'] === null) {
    delete normalized['translators'];
  }
  if (normalized['purchasePrice'] === null || normalized['purchasePrice'] === '') {
    delete normalized['purchasePrice'];
  }
  if (normalized['totalChapters'] === null || normalized['totalChapters'] === '') {
    delete normalized['totalChapters'];
  }
  if (normalized['currentChapter'] === null || normalized['currentChapter'] === '') {
    delete normalized['currentChapter'];
  }
}

/**
 * Normalizes external or AI-generated book records prior to strict Zod validation so
 * missing IDs, timestamps, status aliases, numeric strings, or unknown `totalPages`
 * are safely defaulted instead of discarding valid catalog entries.
 */
export function normalizeImportedBookCandidate(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }

  const record = raw as Record<string, unknown>;
  const title = typeof record['title'] === 'string' ? record['title'].trim() : '';
  const author = typeof record['author'] === 'string' ? record['author'].trim() : '';

  if (!title || !author) {
    return raw;
  }

  const nowIso = new Date().toISOString();
  const normalized: Record<string, unknown> = {
    ...record,
    title,
    author,
    id:
      typeof record['id'] === 'string' && record['id'].trim().length > 0
        ? record['id'].trim()
        : generateFallbackUuid(),
    createdAt:
      typeof record['createdAt'] === 'string' && record['createdAt'].trim().length > 0
        ? record['createdAt'].trim()
        : nowIso,
    updatedAt:
      typeof record['updatedAt'] === 'string' && record['updatedAt'].trim().length > 0
        ? record['updatedAt'].trim()
        : nowIso,
    status: normalizeStatusValue(record['status']),
  };

  cleanOptionalFields(normalized);

  if (typeof normalized['startDate'] === 'string' && normalized['startDate'].trim().length > 0) {
    normalized['startDate'] = sanitizeFutureIsoDate(normalized['startDate']);
  }
  if (typeof normalized['endDate'] === 'string' && normalized['endDate'].trim().length > 0) {
    normalized['endDate'] = sanitizeFutureIsoDate(normalized['endDate']);
  }

  const parsedCurrentPage = parseFiniteNumber(record['currentPage']);
  let currentPage =
    parsedCurrentPage !== undefined && parsedCurrentPage >= 0 ? Math.floor(parsedCurrentPage) : 0;

  const parsedTotalPages = parseFiniteNumber(record['totalPages']);
  const totalPages =
    parsedTotalPages !== undefined && parsedTotalPages >= 1
      ? Math.floor(parsedTotalPages)
      : Math.max(1, currentPage);

  if (currentPage > totalPages && totalPages > 1) {
    currentPage = totalPages;
  }

  normalized['currentPage'] = currentPage;
  normalized['totalPages'] = totalPages;

  const parsedYear = parseFiniteNumber(record['publicationYear']);
  if (parsedYear !== undefined) {
    const truncatedYear = Math.trunc(parsedYear);
    if (truncatedYear > getMaxAllowedYear()) {
      normalized['publicationYear'] = suggestCorrectedYear(truncatedYear);
    } else if (truncatedYear >= MIN_HISTORICAL_PUBLICATION_YEAR) {
      normalized['publicationYear'] = truncatedYear;
    } else {
      delete normalized['publicationYear'];
    }
  } else if (record['publicationYear'] === null || record['publicationYear'] === '') {
    delete normalized['publicationYear'];
  }

  const parsedRating = parseFiniteNumber(record['rating']);
  if (parsedRating !== undefined) {
    normalized['rating'] = parsedRating;
  } else if (record['rating'] === null || record['rating'] === '') {
    delete normalized['rating'];
  }

  const parsedPurchasePrice = parseFiniteNumber(record['purchasePrice']);
  if (parsedPurchasePrice !== undefined) {
    normalized['purchasePrice'] = parsedPurchasePrice;
  } else if (record['purchasePrice'] === null || record['purchasePrice'] === '') {
    delete normalized['purchasePrice'];
  }

  const parsedTotalChapters = parseFiniteNumber(record['totalChapters']);
  if (parsedTotalChapters !== undefined) {
    normalized['totalChapters'] = parsedTotalChapters;
  } else if (record['totalChapters'] === null || record['totalChapters'] === '') {
    delete normalized['totalChapters'];
  }

  const parsedCurrentChapter = parseFiniteNumber(record['currentChapter']);
  if (parsedCurrentChapter !== undefined) {
    normalized['currentChapter'] = parsedCurrentChapter;
  } else if (record['currentChapter'] === null || record['currentChapter'] === '') {
    delete normalized['currentChapter'];
  }

  if (typeof normalized['purchaseCurrency'] === 'string') {
    const trimmedCurrency = normalized['purchaseCurrency'].trim().toUpperCase();
    if (trimmedCurrency) {
      normalized['purchaseCurrency'] = trimmedCurrency;
    } else {
      delete normalized['purchaseCurrency'];
    }
  }

  if (
    typeof normalized['purchaseDate'] === 'string' &&
    normalized['purchaseDate'].trim().length > 0
  ) {
    normalized['purchaseDate'] = sanitizeFutureIsoDate(normalized['purchaseDate']);
  }

  if (typeof normalized['literaryCategory'] === 'string') {
    const trimmedCategory = normalized['literaryCategory'].trim().toLowerCase();
    if (trimmedCategory) {
      normalized['literaryCategory'] = trimmedCategory;
    } else {
      delete normalized['literaryCategory'];
    }
  }

  if (typeof normalized['ownershipStatus'] === 'string') {
    const trimmedOwnership = normalized['ownershipStatus'].trim().toLowerCase();
    if (trimmedOwnership) {
      normalized['ownershipStatus'] = trimmedOwnership;
    } else {
      delete normalized['ownershipStatus'];
    }
  }

  const rawTranslators = record['translators'];
  if (typeof rawTranslators === 'string') {
    const translators = rawTranslators
      .split('|')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (translators.length > 0) {
      normalized['translators'] = translators;
    } else {
      delete normalized['translators'];
    }
  } else if (Array.isArray(rawTranslators)) {
    const translators = rawTranslators
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (translators.length > 0) {
      normalized['translators'] = translators;
    } else {
      delete normalized['translators'];
    }
  } else if (rawTranslators === null) {
    delete normalized['translators'];
  }

  const rawGenreSource = record['genre'] ?? record['genres'] ?? record['tags'];
  delete normalized['genres'];
  delete normalized['tags'];

  if (typeof rawGenreSource === 'string') {
    const items = parseRawGenreInput(rawGenreSource);
    if (items.length > 0) {
      normalized['genre'] = items;
    } else {
      delete normalized['genre'];
    }
  } else if (Array.isArray(rawGenreSource)) {
    const items = normalizeGenreList(
      rawGenreSource.filter((item): item is string => typeof item === 'string')
    );
    if (items.length > 0) {
      normalized['genre'] = items;
    } else {
      delete normalized['genre'];
    }
  } else if (rawGenreSource === null) {
    delete normalized['genre'];
  }

  const rawShelvesSource = record['shelves'];
  if (typeof rawShelvesSource === 'string') {
    const shelves = normalizeShelfList(rawShelvesSource.split(/[,;|]/));
    if (shelves.length > 0) {
      normalized['shelves'] = shelves;
    } else {
      delete normalized['shelves'];
    }
  } else if (Array.isArray(rawShelvesSource)) {
    const shelves = normalizeShelfList(
      rawShelvesSource.filter((item): item is string => typeof item === 'string')
    );
    if (shelves.length > 0) {
      normalized['shelves'] = shelves;
    } else {
      delete normalized['shelves'];
    }
  }

  if (
    normalized['loan'] &&
    typeof normalized['loan'] === 'object' &&
    !Array.isArray(normalized['loan'])
  ) {
    const rawLoan = normalized['loan'] as Record<string, unknown>;
    const borrower = typeof rawLoan['borrower'] === 'string' ? rawLoan['borrower'].trim() : '';
    const lentDate = typeof rawLoan['lentDate'] === 'string' ? rawLoan['lentDate'].trim() : '';
    const notes = typeof rawLoan['notes'] === 'string' ? rawLoan['notes'].trim() : '';
    if (borrower && lentDate) {
      normalized['loan'] = {
        borrower,
        lentDate,
        ...(notes ? { notes } : {}),
      };
    } else {
      delete normalized['loan'];
    }
  }

  return normalized;
}
