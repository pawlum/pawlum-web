import { getLocaleCollator } from '@core/utils/date-formatter';
import { SagaAggregation, SagaSortOption } from '@domain/series/models/series.model';

/**
 * Deterministically sorts saga aggregations by the requested sort option.
 */
export function sortSagas(
  sagas: readonly SagaAggregation[],
  sortOption: SagaSortOption
): SagaAggregation[] {
  const baseCollator = getLocaleCollator('es-ES', { sensitivity: 'base' });
  return [...sagas].sort((a, b) => {
    switch (sortOption) {
      case 'recent': {
        const timeA = new Date(a.lastActivityAt || 0).getTime();
        const timeB = new Date(b.lastActivityAt || 0).getTime();
        if (timeB !== timeA) {
          return timeB - timeA;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'completed-first': {
        const compA = a.statusCategory === 'completed' ? 1 : 0;
        const compB = b.statusCategory === 'completed' ? 1 : 0;
        if (compB !== compA) {
          return compB - compA;
        }
        if (b.progressPercent !== a.progressPercent) {
          return b.progressPercent - a.progressPercent;
        }
        const timeA = new Date(a.lastActivityAt || 0).getTime();
        const timeB = new Date(b.lastActivityAt || 0).getTime();
        if (timeB !== timeA) {
          return timeB - timeA;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'progress-desc': {
        if (b.progressPercent !== a.progressPercent) {
          return b.progressPercent - a.progressPercent;
        }
        if (b.completedCount !== a.completedCount) {
          return b.completedCount - a.completedCount;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'volumes-desc': {
        if (b.totalTargetVolumes !== a.totalTargetVolumes) {
          return b.totalTargetVolumes - a.totalTargetVolumes;
        }
        if (b.ownedCount !== a.ownedCount) {
          return b.ownedCount - a.ownedCount;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'volumes-asc': {
        if (a.totalTargetVolumes !== b.totalTargetVolumes) {
          return a.totalTargetVolumes - b.totalTargetVolumes;
        }
        if (a.ownedCount !== b.ownedCount) {
          return a.ownedCount - b.ownedCount;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'missing-desc': {
        if (b.missingVolumes.length !== a.missingVolumes.length) {
          return b.missingVolumes.length - a.missingVolumes.length;
        }
        if (b.totalTargetVolumes !== a.totalTargetVolumes) {
          return b.totalTargetVolumes - a.totalTargetVolumes;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'pages-desc': {
        if (b.totalPages !== a.totalPages) {
          return b.totalPages - a.totalPages;
        }
        if (b.ownedCount !== a.ownedCount) {
          return b.ownedCount - a.ownedCount;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'rating-desc': {
        const ratingA = a.averageRating ?? -1;
        const ratingB = b.averageRating ?? -1;
        if (ratingB !== ratingA) {
          return ratingB - ratingA;
        }
        if (b.progressPercent !== a.progressPercent) {
          return b.progressPercent - a.progressPercent;
        }
        return baseCollator.compare(a.name, b.name);
      }
      case 'title-asc':
        return baseCollator.compare(a.name, b.name);
      case 'title-desc':
        return baseCollator.compare(b.name, a.name);
    }
  });
}
