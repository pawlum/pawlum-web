import { I18nService } from '../../../../../core/i18n/i18n.service';
import { CatalogFilterCriteria, CatalogMetadataFilter } from '../../../models/catalog-filter.model';
import { normalizeGenreKey, normalizeShelfKey } from '@domain/books/utils/tag-normalization.utils';
import { SeriesFilterOption } from '../../modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal';

type CatalogCopy = ReturnType<I18nService['t']>['catalog'];
export interface ActiveFilterChip {
  id: string;
  label: string;
  patch: Partial<CatalogFilterCriteria>;
}
export function buildActiveFilterChips(
  c: CatalogFilterCriteria,
  t: CatalogCopy,
  seriesOptions: readonly SeriesFilterOption[]
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (c.format !== 'all') {
    chips.push({
      id: 'format',
      label: `${t.activeChips.formatPrefix}: ${c.format}`,
      patch: { format: 'all' },
    });
  }

  if (c.minRating > 0) {
    chips.push({
      id: 'minRating',
      label: `${t.activeChips.ratingPrefix}: ${c.minRating}★+`,
      patch: { minRating: 0 },
    });
  }

  for (const genre of c.genres) {
    const targetKey = normalizeGenreKey(genre);
    chips.push({
      id: `genre:${targetKey}`,
      label: `${t.activeChips.genrePrefix}: ${genre}`,
      patch: {
        genres: c.genres.filter((g) => normalizeGenreKey(g) !== targetKey),
      },
    });
  }

  if (c.sagaScope !== 'all') {
    chips.push({
      id: 'sagaScope',
      label:
        c.sagaScope === 'in-saga'
          ? t.advancedModal.sagaScopeInSaga
          : t.advancedModal.sagaScopeStandalone,
      patch: { sagaScope: 'all' },
    });
  }

  if (c.seriesId) {
    const seriesName = seriesOptions.find((s) => s.id === c.seriesId)?.name ?? c.seriesId;
    chips.push({
      id: 'seriesId',
      label: `${t.activeChips.seriesPrefix}: ${seriesName}`,
      patch: { seriesId: undefined },
    });
  }

  if (c.coverFilter !== 'all') {
    chips.push({
      id: 'coverFilter',
      label:
        c.coverFilter === 'missing-cover'
          ? t.advancedModal.coverMissingCover
          : t.advancedModal.coverHasCover,
      patch: { coverFilter: 'all' },
    });
  }

  if (c.metadataFilter !== 'all') {
    chips.push({
      id: 'metadataFilter',
      label: getMetadataLabel(c.metadataFilter, t),
      patch: { metadataFilter: 'all' },
    });
  }

  if (c.publicationYearMin !== undefined || c.publicationYearMax !== undefined) {
    const range =
      c.publicationYearMin !== undefined && c.publicationYearMax !== undefined
        ? `${c.publicationYearMin}–${c.publicationYearMax}`
        : c.publicationYearMin !== undefined
          ? `≥ ${c.publicationYearMin}`
          : `≤ ${c.publicationYearMax}`;
    chips.push({
      id: 'pubYear',
      label: `${t.activeChips.pubYearPrefix}: ${range}`,
      patch: { publicationYearMin: undefined, publicationYearMax: undefined },
    });
  }

  if (c.readingYear !== undefined) {
    chips.push({
      id: 'readingYear',
      label: `${t.activeChips.readingYearPrefix}: ${c.readingYear}`,
      patch: { readingYear: undefined },
    });
  }

  if (c.pagesMin !== undefined || c.pagesMax !== undefined) {
    const range =
      c.pagesMin !== undefined && c.pagesMax !== undefined
        ? `${c.pagesMin}–${c.pagesMax}`
        : c.pagesMin !== undefined
          ? `${c.pagesMin}+`
          : `≤ ${c.pagesMax}`;
    chips.push({
      id: 'pages',
      label: `${t.activeChips.pagesPrefix}: ${range}`,
      patch: { pagesMin: undefined, pagesMax: undefined },
    });
  }

  if (c.publisher?.trim()) {
    chips.push({
      id: 'publisher',
      label: `${t.activeChips.publisherPrefix}: ${c.publisher.trim()}`,
      patch: { publisher: undefined },
    });
  }

  for (const shelf of c.shelves ?? []) {
    const targetKey = normalizeShelfKey(shelf);
    chips.push({
      id: `shelf:${targetKey}`,
      label: `${t.activeChips.shelfPrefix}: ${shelf}`,
      patch: {
        shelves: (c.shelves ?? []).filter((s) => normalizeShelfKey(s) !== targetKey),
      },
    });
  }

  if (c.lentOnly) {
    chips.push({
      id: 'lentOnly',
      label: t.activeChips.lentOnlyLabel,
      patch: { lentOnly: false },
    });
  }

  return chips;
}

function getMetadataLabel(filter: CatalogMetadataFilter, t: CatalogCopy): string {
  const m = t.advancedModal;
  switch (filter) {
    case 'missing-isbn':
      return m.metadataMissingIsbn;
    case 'missing-publisher':
      return m.metadataMissingPublisher;
    case 'missing-year':
      return m.metadataMissingYear;
    case 'missing-pages':
      return m.metadataMissingPages;
    case 'unrated':
      return m.metadataUnrated;
    case 'has-notes':
      return m.metadataHasNotes;
    case 'all':
      return m.metadataAll;
  }
}
