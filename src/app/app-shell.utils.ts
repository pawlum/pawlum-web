import { ReadingFamiliarSnapshot } from './core/models/reading-familiar.model';

export function buildReadingFamiliarSnapshot(
  logs: readonly { date: string; pagesRead: number; timeSpentMinutes?: number }[],
  books: readonly { status: string; title: string }[],
  today: string,
  streakDays: number
): ReadingFamiliarSnapshot {
  let todayPages = 0;
  let todayMinutes = 0;
  for (const log of logs) {
    if (log.date.slice(0, 10) === today) {
      todayPages += Math.max(0, log.pagesRead);
      todayMinutes += Math.max(0, log.timeSpentMinutes ?? 0);
    }
  }
  const activeBook = books.find((book) => book.status === 'reading');
  return { todayPages, todayMinutes, activeBookTitle: activeBook?.title ?? null, streakDays };
}

export function formatLocalToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
