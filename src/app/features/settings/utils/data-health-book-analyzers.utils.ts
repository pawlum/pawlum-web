import { Book, ReadingLog } from '@domain/books/models/book.model';
import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  extractYearFromIsoPrefix,
  isValidPublicationYear,
  isValidReadingActivityYear,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';
import { DataHealthIssue, DataHealthIssueCategory } from '../models/data-health.model';
import {
  interpolateHealthTemplate,
  normalizeBookText,
  scoreBookCompleteness,
  type DataHealthTranslations,
} from './data-health-common.utils';

export function collectBookIssues(
  books: Book[],
  t: DataHealthTranslations,
  issuesByCategory: Record<DataHealthIssueCategory, DataHealthIssue[]>
): void {
  const temporal = issuesByCategory['temporal-anomaly'];
  const progress = issuesByCategory['progress-mismatch'];

  for (const book of books) {
    if (typeof book.publicationYear === 'number' && !isValidPublicationYear(book.publicationYear)) {
      const suggestedYear = suggestCorrectedYear(book.publicationYear);
      temporal.push({
        id: `temporal-book-pubyear:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.pubYearAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.pubYearAnomalyDescription, {
          year: book.publicationYear,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.publicationYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    const startYear = extractYearFromIsoPrefix(book.startDate);
    if (startYear !== null && !isValidReadingActivityYear(startYear)) {
      const suggestedYear = suggestCorrectedYear(startYear);
      temporal.push({
        id: `temporal-book-startdate:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.startDateAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.startDateAnomalyDescription, {
          date: book.startDate ?? '',
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${startYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    const endYear = extractYearFromIsoPrefix(book.endDate);
    if (endYear !== null && !isValidReadingActivityYear(endYear)) {
      const suggestedYear = suggestCorrectedYear(endYear);
      temporal.push({
        id: `temporal-book-enddate:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.endDateAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.endDateAnomalyDescription, {
          date: book.endDate ?? '',
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${endYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    if (book.startDate && book.endDate && book.endDate < book.startDate) {
      temporal.push({
        id: `temporal-book-inverted:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.invertedDatesTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.invertedDatesDescription, {
          startDate: book.startDate,
          endDate: book.endDate,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.startDate} ↔ ${book.endDate}`,
        canAutoFix: true,
      });
    }

    if (book.status === 'completed' && book.totalPages <= 1) {
      progress.push({
        id: `progress-completed-placeholder:${book.id}`,
        category: 'progress-mismatch',
        severity: 'low',
        title: interpolateHealthTemplate(t.issues.completedPlaceholderPagesTitle, {
          title: book.title,
        }),
        description: interpolateHealthTemplate(t.issues.completedPlaceholderPagesDescription, {
          totalPages: book.totalPages,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: t.issues.manualFixHint,
        canAutoFix: false,
      });
    } else if (book.status === 'completed' && book.currentPage < book.totalPages) {
      progress.push({
        id: `progress-completed-pages:${book.id}`,
        category: 'progress-mismatch',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.completedPagesMismatchTitle, {
          title: book.title,
        }),
        description: interpolateHealthTemplate(t.issues.completedPagesMismatchDescription, {
          currentPage: book.currentPage,
          totalPages: book.totalPages,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.currentPage} → ${book.totalPages} p.`,
        canAutoFix: true,
      });
    }

    if (book.status === 'pending' && book.currentPage > 0) {
      progress.push({
        id: `progress-pending-progress:${book.id}`,
        category: 'progress-mismatch',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.pendingWithProgressTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.pendingWithProgressDescription, {
          currentPage: book.currentPage,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: 'pending → reading',
        canAutoFix: true,
      });
    }
  }
}

export function collectReadingLogIssues(
  logs: ReadingLog[],
  booksById: Map<string, Book>,
  t: DataHealthTranslations,
  temporalIssues: DataHealthIssue[]
): void {
  for (const log of logs) {
    const year = extractYearFromIsoPrefix(log.date);
    if (year !== null && !isValidReadingActivityYear(year)) {
      const suggestedYear = suggestCorrectedYear(year);
      const bookTitle = booksById.get(log.bookId)?.title ?? log.bookId;
      temporalIssues.push({
        id: `temporal-log-date:${log.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.logDateAnomalyTitle, { title: bookTitle }),
        description: interpolateHealthTemplate(t.issues.logDateAnomalyDescription, {
          date: log.date,
        }),
        affectedBookIds: [log.bookId],
        affectedLogIds: [log.id],
        suggestedValueLabel: `${year} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }
  }
}

export function collectDuplicateBookIssues(
  books: Book[],
  t: DataHealthTranslations,
  duplicateIssues: DataHealthIssue[]
): void {
  const byIsbn = new Map<string, Book[]>();
  const groupedBookIds = new Set<string>();

  for (const book of books) {
    const normalized = normalizeIsbn(book.isbn ?? '');
    if (!normalized) {
      continue;
    }
    const group = byIsbn.get(normalized);
    if (group) {
      group.push(book);
    } else {
      byIsbn.set(normalized, [book]);
    }
  }

  for (const [isbnKey, group] of byIsbn.entries()) {
    if (group.length < 2) {
      continue;
    }
    const sorted = [...group].sort((a, b) => scoreBookCompleteness(b) - scoreBookCompleteness(a));
    for (const b of sorted) {
      groupedBookIds.add(b.id);
    }
    duplicateIssues.push({
      id: `duplicate-book:isbn:${isbnKey}`,
      category: 'duplicate-book',
      severity: 'medium',
      title: interpolateHealthTemplate(t.issues.duplicateBookTitle, { title: sorted[0].title }),
      description: interpolateHealthTemplate(t.issues.duplicateBookDescription, {
        count: sorted.length,
        reason: `ISBN ${isbnKey}`,
      }),
      affectedBookIds: sorted.map((b) => b.id),
      suggestedValueLabel: sorted[0].title,
      canAutoFix: false,
    });
  }

  const byTitleAuthor = new Map<string, Book[]>();
  for (const book of books) {
    if (groupedBookIds.has(book.id)) {
      continue;
    }
    const titleKey = normalizeBookText(book.title);
    const authorKey = normalizeBookText(book.author);
    if (!titleKey) {
      continue;
    }
    const compositeKey = `${titleKey}::${authorKey}`;
    const group = byTitleAuthor.get(compositeKey);
    if (group) {
      group.push(book);
    } else {
      byTitleAuthor.set(compositeKey, [book]);
    }
  }

  for (const [compositeKey, group] of byTitleAuthor.entries()) {
    if (group.length < 2) {
      continue;
    }
    const sorted = [...group].sort((a, b) => scoreBookCompleteness(b) - scoreBookCompleteness(a));
    duplicateIssues.push({
      id: `duplicate-book:title:${compositeKey}`,
      category: 'duplicate-book',
      severity: 'medium',
      title: interpolateHealthTemplate(t.issues.duplicateBookTitle, { title: sorted[0].title }),
      description: interpolateHealthTemplate(t.issues.duplicateBookDescription, {
        count: sorted.length,
        reason: sorted[0].author || sorted[0].title,
      }),
      affectedBookIds: sorted.map((b) => b.id),
      suggestedValueLabel: sorted[0].title,
      canAutoFix: false,
    });
  }
}
