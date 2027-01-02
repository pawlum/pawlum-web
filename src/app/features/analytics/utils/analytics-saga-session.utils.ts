import { SagaAggregation } from '@domain/series/models/series.model';
import { getLocaleCollator } from '../../../core/utils/date-formatter';
import {
  SagaAnalyticsSummary,
  SessionDepthSummary,
  SessionRecord,
} from '../models/analytics.model';
import { HybridDataset } from './analytics-period.utils';
export {
  getAnalyticsDrilldownBooks,
  getAnalyticsDrilldownItems,
} from './analytics-drilldown.utils';

export function computeSagaAnalytics(sagas: readonly SagaAggregation[]): SagaAnalyticsSummary {
  let completedSagas = 0;
  let activeSagas = 0;
  let volumesRead = 0;
  let volumesRemaining = 0;

  for (const saga of sagas) {
    if (saga.statusCategory === 'completed') completedSagas += 1;
    else if (saga.statusCategory === 'reading') activeSagas += 1;
    volumesRead += saga.completedCount;
    if (saga.statusCategory !== 'dropped' && !saga.isDropped) {
      volumesRemaining += Math.max(0, saga.totalTargetVolumes - saga.completedCount);
    }
  }

  const totalVolumes = volumesRead + volumesRemaining;
  return {
    totalSagas: sagas.length,
    completedSagas,
    activeSagas,
    overallCompletionPercent: totalVolumes > 0 ? Math.round((volumesRead / totalVolumes) * 100) : 0,
    volumesRead,
    volumesRemaining,
    topSagasByPages: [...sagas]
      .sort((a, b) => b.readPages - a.readPages || getLocaleCollator().compare(a.name, b.name))
      .slice(0, 5)
      .map((saga) => ({
        sagaId: saga.id,
        name: saga.name,
        readPages: saga.readPages,
        totalPages: saga.totalPages,
        progressPercent: saga.progressPercent,
        completedCount: saga.completedCount,
        totalTargetVolumes: saga.totalTargetVolumes,
        statusCategory: saga.statusCategory,
      })),
  };
}

export function computeSessionDepth(dataset: HybridDataset): SessionDepthSummary {
  const { periodLogs, allBooks } = dataset;
  const bookTitles = new Map(allBooks.map((book) => [book.id, book.title]));
  let weekendPages = 0;
  let weekdayPages = 0;
  let totalSessions = 0;
  let longestSession: SessionRecord | null = null;

  for (const { log, isoDate } of periodLogs) {
    if (log.pagesRead <= 0) continue;
    const date = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    totalSessions += 1;
    const day = date.getDay();
    if (day === 0 || day === 6) weekendPages += log.pagesRead;
    else weekdayPages += log.pagesRead;

    if (
      !longestSession ||
      log.pagesRead > longestSession.pages ||
      (log.pagesRead === longestSession.pages && isoDate > longestSession.date)
    ) {
      longestSession = {
        date: isoDate,
        pages: log.pagesRead,
        bookId: log.bookId,
        bookTitle: bookTitles.get(log.bookId) ?? '',
      };
    }
  }

  const totalPages = weekendPages + weekdayPages;
  const weekendPagesPercent = totalPages > 0 ? Math.round((weekendPages / totalPages) * 100) : 0;

  return {
    weekendPagesPercent,
    weekdayPagesPercent: totalPages > 0 ? 100 - weekendPagesPercent : 0,
    averagePagesPerSession:
      totalSessions > 0 ? Math.round((totalPages / totalSessions) * 10) / 10 : 0,
    longestSession,
    totalSessions,
  };
}
