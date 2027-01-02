import type { ParamMap } from '@angular/router';
import {
  BOOK_STATUS_CONFIG,
  type Book,
  type BookStatus,
  type ReadingLog,
} from '@domain/books/models/book.model';
import { getBookFormats } from '@domain/books/utils/book-format.utils';
import { normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { canonicalizeBookFormat } from './book-form.utils';

export interface ParsedCatalogQueryParams {
  genre?: string;
  shelf?: string;
  hasQuery: boolean;
  query: string;
  hasStatus: boolean;
  status: BookStatus | 'all';
  action?: 'add' | 'import-ebook';
}

export function parseCatalogQueryParams(params: ParamMap): ParsedCatalogQueryParams {
  const statusParam = params.get('status')?.trim();
  const status: BookStatus | 'all' =
    statusParam && statusParam in BOOK_STATUS_CONFIG ? (statusParam as BookStatus) : 'all';
  const rawAction = params.get('action')?.trim();
  const action = rawAction === 'add' || rawAction === 'import-ebook' ? rawAction : undefined;

  return {
    genre: params.get('genre')?.trim() || undefined,
    shelf: params.get('shelf')?.trim() || undefined,
    hasQuery: params.has('q'),
    query: params.get('q')?.trim() ?? '',
    hasStatus: params.has('status'),
    status,
    action,
  };
}

export function renameShelfInSelection(
  current: readonly string[],
  oldName: string,
  newName: string
): string[] | null {
  const oldKey = normalizeShelfKey(oldName);
  if (!current.some((shelf) => normalizeShelfKey(shelf) === oldKey)) {
    return null;
  }

  const seen = new Set<string>();
  const next: string[] = [];
  for (const shelf of current) {
    const candidate = normalizeShelfKey(shelf) === oldKey ? newName : shelf;
    const key = normalizeShelfKey(candidate);
    if (key && !seen.has(key)) {
      seen.add(key);
      next.push(candidate);
    }
  }
  return next;
}

export function removeShelfFromSelection(
  current: readonly string[],
  shelfToRemove: string
): string[] | null {
  const targetKey = normalizeShelfKey(shelfToRemove);
  if (!current.some((item) => normalizeShelfKey(item) === targetKey)) {
    return null;
  }
  return current.filter((item) => normalizeShelfKey(item) !== targetKey);
}

export function groupLogsByBookId(logs: readonly ReadingLog[]): Map<string, ReadingLog[]> {
  const map = new Map<string, ReadingLog[]>();
  for (const log of logs) {
    const list = map.get(log.bookId);
    if (list) {
      list.push(log);
    } else {
      map.set(log.bookId, [log]);
    }
  }
  return map;
}

export function computeAvailableFormats(books: readonly Book[]): string[] {
  const formatsSet = new Set<string>(['Físico', 'Ebook', 'Audiolibro']);
  for (const book of books) {
    for (const fmt of getBookFormats(book)) {
      formatsSet.add(canonicalizeBookFormat(fmt));
    }
  }
  return Array.from(formatsSet);
}

export function computePublicationYearBounds(books: readonly Book[]): {
  min: number | undefined;
  max: number | undefined;
} {
  let min: number | undefined;
  let max: number | undefined;
  for (const book of books) {
    const y = book.publicationYear;
    if (typeof y === 'number' && Number.isFinite(y)) {
      min = min === undefined ? y : Math.min(min, y);
      max = max === undefined ? y : Math.max(max, y);
    }
  }
  return { min, max };
}

export function toggleIdInReadonlySet(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

export function attachCatalogSentinelObserver(
  sentinelEl: HTMLElement | null,
  hasMore: boolean,
  onLoadMore: () => void,
  onFallbackLoadAll: () => void
): IntersectionObserver | null {
  if (!sentinelEl || !hasMore) {
    return null;
  }
  if (typeof IntersectionObserver !== 'function') {
    onFallbackLoadAll();
    return null;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onLoadMore();
      }
    },
    { rootMargin: '800px 0px' }
  );
  observer.observe(sentinelEl);
  return observer;
}

export function applyCatalogQueryParamsToFilter(
  params: ParamMap,
  filter: {
    selectedGenre: () => string | undefined;
    setGenre: (genre: string | undefined) => void;
    criteria: () => { shelves: readonly string[]; searchQuery: string; status: BookStatus | 'all' };
    setShelves: (shelves: string[]) => void;
    setSearchQuery: (query: string) => void;
    setStatus: (status: BookStatus | 'all') => void;
  },
  onAction: (action: 'add' | 'import-ebook') => void
): void {
  const parsed = parseCatalogQueryParams(params);
  if (parsed.genre !== filter.selectedGenre()) {
    filter.setGenre(parsed.genre);
  }
  const curShelves = filter.criteria().shelves;
  const singleShelf = curShelves.length === 1 ? curShelves[0] : undefined;
  if (parsed.shelf !== singleShelf) {
    filter.setShelves(parsed.shelf ? [parsed.shelf] : []);
  }
  if (parsed.hasQuery && parsed.query !== filter.criteria().searchQuery) {
    filter.setSearchQuery(parsed.query);
  }
  if (parsed.hasStatus && parsed.status !== filter.criteria().status) {
    filter.setStatus(parsed.status);
  }
  if (parsed.action) {
    onAction(parsed.action);
  }
}
