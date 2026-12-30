import { describe, expect, it } from 'vitest';
import { ES_TRANSLATIONS } from '../../../core/i18n/i18n-test-dictionaries';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { DataHealthIssue } from '../models/data-health.model';
import { collectOrphanAnnotationIssues } from './data-health-analyzers.utils';

function makeAnnotation(overrides: Partial<ReadingAnnotation> = {}): ReadingAnnotation {
  return {
    id: 'ann-1',
    bookId: 'book-1',
    type: 'note',
    content: 'Reading note',
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('collectOrphanAnnotationIssues', () => {
  const t = ES_TRANSLATIONS.settings.dataHealth;

  it('does not report issues when all annotations reference existing books', () => {
    const issues: DataHealthIssue[] = [];
    collectOrphanAnnotationIssues(
      [makeAnnotation({ bookId: 'book-1' })],
      new Set(['book-1']),
      t,
      issues
    );
    expect(issues).toHaveLength(0);
  });

  it('reports an auto-fixable orphan-annotations-cleanup issue for missing books', () => {
    const issues: DataHealthIssue[] = [];
    collectOrphanAnnotationIssues(
      [
        makeAnnotation({ id: 'ann-valid', bookId: 'book-1' }),
        makeAnnotation({ id: 'ann-orphan-1', bookId: 'missing-1' }),
        makeAnnotation({ id: 'ann-orphan-2', bookId: 'missing-2' }),
      ],
      new Set(['book-1']),
      t,
      issues
    );

    expect(issues).toHaveLength(1);
    expect(issues[0].id).toBe('orphan-annotations-cleanup');
    expect(issues[0].category).toBe('orphan-asset');
    expect(issues[0].canAutoFix).toBe(true);
    expect(issues[0].affectedBookIds).toEqual(['missing-1', 'missing-2']);
    expect(issues[0].reclaimedBytes).toBeGreaterThan(0);
  });
});
