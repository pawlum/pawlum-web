import { I18nService } from '../../../core/i18n/i18n.service';
import { Book } from '@domain/books/models/book.model';
import { normalizeIsbn } from '../../books/utils/isbn.utils';
import { DataHealthIssue } from '../models/data-health.model';

export type DataHealthTranslations = ReturnType<I18nService['t']>['settings']['dataHealth'];

export function interpolateHealthTemplate(
  template: string,
  params: Record<string, string | number>
): string {
  let result = template;
  for (const [key, value] of Object.entries(params)) {
    result = result.replaceAll(`{${key}}`, String(value));
  }
  return result;
}

export function replaceIsoYearPrefix(rawDate: string, correctedYear: number): string {
  const paddedYear = String(correctedYear).padStart(4, '0');
  return `${paddedYear}${rawDate.slice(4)}`;
}

export function normalizeBookText(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function scoreBookCompleteness(book: Book): number {
  let score = 0;
  if (book.coverUrl?.trim()) score += 3;
  if (book.totalPages > 1) score += 2;
  if (normalizeIsbn(book.isbn ?? '')) score += 2;
  if (book.publicationYear) score += 1;
  if (book.publisher?.trim()) score += 1;
  if (book.series?.name?.trim()) score += 1;
  score += Math.min(0.99, Math.max(0, book.currentPage) / 10000);
  return score;
}

export function pickCanonicalSagaName(books: Book[], existingMetadataName?: string): string {
  const trimmedMeta = existingMetadataName?.trim();
  if (trimmedMeta) {
    return trimmedMeta;
  }

  const frequency = new Map<string, number>();
  for (const book of books) {
    const trimmed = book.series?.name?.trim();
    if (!trimmed) {
      continue;
    }
    frequency.set(trimmed, (frequency.get(trimmed) ?? 0) + 1);
  }

  let bestName = '';
  let bestCount = -1;
  for (const [name, count] of frequency.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestName = name;
    }
  }
  return bestName;
}

export function computeHealthScore(issues: DataHealthIssue[]): number {
  if (issues.length === 0) {
    return 100;
  }

  let penalty = 0;
  for (const issue of issues) {
    switch (issue.severity) {
      case 'high':
        penalty += 15;
        break;
      case 'medium':
        penalty += 8;
        break;
      case 'low':
        penalty += 4;
        break;
    }
  }

  return Math.max(0, Math.min(99, 100 - penalty));
}
