import { downloadBlobFile } from '../../../shared/utils/web-share.utils';
import { renderReadingCardToCanvas } from './reading-card-layout.utils';
export { resolveReadingCardPalette } from './reading-card-canvas.utils';
export { renderReadingCardToCanvas } from './reading-card-layout.utils';

export type ReadingCardStyleId =
  'editorial-light' | 'editorial-dark' | 'warm-parchment' | 'accent-bold';

export const READING_CARD_STYLE_IDS: readonly ReadingCardStyleId[] = [
  'editorial-light',
  'editorial-dark',
  'warm-parchment',
  'accent-bold',
] as const;

export interface ReadingCardPalette {
  id: ReadingCardStyleId;
  background: string;
  cardFill: string;
  cardBorder: string;
  inkColor: string;
  mutedColor: string;
  brandColor: string;
  accentBarColor: string;
  stripColor: string;
  useGradientOverlay: boolean;
  showEditorialDivider: boolean;
}

export interface ReadingCardPayload {
  title: string;
  periodLabel: string;
  completedBooks: number;
  pagesRead: number;
  activeDays: number;
  longestStreak: number;
  topGenre: string | null;
  topAuthor: string | null;
  accentColor: string;
  styleId?: ReadingCardStyleId;
  surfaceColor?: string;
  inkColor?: string;
  mutedColor?: string;
  locale: string;
  labels: {
    booksRead: string;
    pagesRead: string;
    activeDays: string;
    streak: string;
    topGenre: string;
    topAuthor: string;
  };
}

export const READING_CARD_WIDTH = 1080;
export const READING_CARD_HEIGHT = 1350;
export const READING_CARD_DEFAULT_SCALE = 1;
export const READING_CARD_EXPORT_SCALE = 2;

export interface RenderReadingCardOptions {
  /** Multiplier for the backing canvas resolution (e.g. 2 for crisp HiDPI PNG export). */
  scale?: number;
}

export function buildReadingCardFilename(payload: ReadingCardPayload): string {
  const slug =
    payload.periodLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'summary';
  const styleSuffix = payload.styleId ? `-${payload.styleId}` : '';
  return `pawlum-stats-${slug}${styleSuffix}.png`;
}

/**
 * Builds a concise, emoji-light editorial plain-text summary suitable for social sharing.
 */
export function buildReadingCardShareText(payload: ReadingCardPayload): string {
  const lines: string[] = [
    `${payload.title} · ${payload.periodLabel}`,
    `${payload.labels.booksRead}: ${payload.completedBooks.toLocaleString(payload.locale)}`,
    `${payload.labels.pagesRead}: ${payload.pagesRead.toLocaleString(payload.locale)}`,
    `${payload.labels.activeDays}: ${payload.activeDays.toLocaleString(payload.locale)}`,
    `${payload.labels.streak}: ${payload.longestStreak.toLocaleString(payload.locale)}`,
  ];

  if (payload.topGenre) {
    lines.push(`${payload.labels.topGenre}: ${payload.topGenre}`);
  }
  if (payload.topAuthor) {
    lines.push(`${payload.labels.topAuthor}: ${payload.topAuthor}`);
  }

  lines.push('— Pawlum');
  return lines.join('\n');
}

/**
 * Renders the reading card into a PNG Blob (default 2x HiDPI resolution for crisp social sharing).
 */
export async function renderReadingCardToBlob(
  payload: ReadingCardPayload,
  doc: Document = document,
  options?: RenderReadingCardOptions
): Promise<Blob | null> {
  const canvas = doc.createElement('canvas');
  const rendered = renderReadingCardToCanvas(canvas, payload, {
    scale: options?.scale ?? READING_CARD_EXPORT_SCALE,
  });
  if (!rendered) {
    return null;
  }

  return new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((result) => resolve(result), 'image/png');
    } else {
      resolve(null);
    }
  });
}

export async function exportReadingCardPng(
  payload: ReadingCardPayload,
  doc: Document = document
): Promise<boolean> {
  const canvas = doc.createElement('canvas');
  const rendered = renderReadingCardToCanvas(canvas, payload, {
    scale: READING_CARD_EXPORT_SCALE,
  });
  if (!rendered) {
    return false;
  }

  const filename = buildReadingCardFilename(payload);

  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((result) => resolve(result), 'image/png');
    } else {
      resolve(null);
    }
  });

  if (blob && downloadBlobFile(blob, filename, doc)) {
    return true;
  }

  if (typeof canvas.toDataURL === 'function') {
    const dataUrl = canvas.toDataURL('image/png');
    const link = doc.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
    return true;
  }

  return false;
}
