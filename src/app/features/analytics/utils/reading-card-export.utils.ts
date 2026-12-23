import { downloadBlobFile } from '../../../shared/utils/web-share.utils';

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

/**
 * Resolves a high-contrast, WCAG AA compliant palette for the selected Reading Card style.
 */
export function resolveReadingCardPalette(
  styleId: ReadingCardStyleId,
  accentColor: string
): ReadingCardPalette {
  const safeAccent = accentColor.trim() || '#8b5e3c';

  switch (styleId) {
    case 'editorial-dark':
      return {
        id: 'editorial-dark',
        background: '#141312',
        cardFill: '#1f1d1b',
        cardBorder: 'rgba(245, 242, 237, 0.16)',
        inkColor: '#f5f2ed',
        mutedColor: '#b8b0a6',
        brandColor: safeAccent,
        accentBarColor: safeAccent,
        stripColor: safeAccent,
        useGradientOverlay: false,
        showEditorialDivider: false,
      };
    case 'warm-parchment':
      return {
        id: 'warm-parchment',
        background: '#f5efe2',
        cardFill: '#ebe2cf',
        cardBorder: 'rgba(43, 33, 24, 0.18)',
        inkColor: '#2b2118',
        mutedColor: '#665342',
        brandColor: '#9a5b25',
        accentBarColor: '#9a5b25',
        stripColor: '#9a5b25',
        useGradientOverlay: false,
        showEditorialDivider: true,
      };
    case 'accent-bold':
      return {
        id: 'accent-bold',
        background: safeAccent,
        cardFill: 'rgba(255, 255, 255, 0.14)',
        cardBorder: 'rgba(255, 255, 255, 0.28)',
        inkColor: '#ffffff',
        mutedColor: 'rgba(255, 255, 255, 0.88)',
        brandColor: '#ffffff',
        accentBarColor: '#ffffff',
        stripColor: '#ffffff',
        useGradientOverlay: true,
        showEditorialDivider: false,
      };
    case 'editorial-light':
    default:
      return {
        id: 'editorial-light',
        background: '#fcfbf8',
        cardFill: '#f3efe7',
        cardBorder: 'rgba(28, 25, 23, 0.14)',
        inkColor: '#1c1917',
        mutedColor: '#57534e',
        brandColor: safeAccent,
        accentBarColor: safeAccent,
        stripColor: safeAccent,
        useGradientOverlay: false,
        showEditorialDivider: false,
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.closePath();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (typeof ctx.measureText !== 'function') {
    return text;
  }
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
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

export function renderReadingCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: ReadingCardPayload,
  options?: RenderReadingCardOptions
): boolean {
  const rawScale = options?.scale ?? READING_CARD_DEFAULT_SCALE;
  const scale = Number.isFinite(rawScale) && rawScale > 0 ? Math.min(rawScale, 3) : 1;

  canvas.width = Math.round(READING_CARD_WIDTH * scale);
  canvas.height = Math.round(READING_CARD_HEIGHT * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return false;
  }

  if (scale !== 1 && typeof ctx.scale === 'function') {
    ctx.scale(scale, scale);
  }

  const palette = resolveReadingCardPalette(
    payload.styleId ?? 'editorial-light',
    payload.accentColor
  );

  // Base background
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, READING_CARD_WIDTH, READING_CARD_HEIGHT);

  // Contrast-safe gradient scrim for Bold Accent style
  if (palette.useGradientOverlay) {
    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(0, 0, READING_CARD_WIDTH, READING_CARD_HEIGHT);
      grad.addColorStop(0, 'rgba(15, 13, 12, 0.30)');
      grad.addColorStop(1, 'rgba(15, 13, 12, 0.62)');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = 'rgba(15, 13, 12, 0.48)';
    }
    ctx.fillRect(0, 0, READING_CARD_WIDTH, READING_CARD_HEIGHT);
  }

  // Subtle editorial inner border
  ctx.save();
  drawRoundedRect(ctx, 36, 36, READING_CARD_WIDTH - 72, READING_CARD_HEIGHT - 72, 32);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Top accent bar
  ctx.fillStyle = palette.accentBarColor;
  ctx.fillRect(0, 0, READING_CARD_WIDTH, 16);

  // Brand + Period header
  ctx.fillStyle = palette.brandColor;
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('PAWLUM', 84, 118);

  // Period pill aligned right in the brand row
  const periodLabel = truncateCanvasText(ctx, payload.periodLabel, 380);
  if (typeof ctx.measureText === 'function') {
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    const pillTextWidth = ctx.measureText(periodLabel).width;
    const pillWidth = Math.min(420, Math.max(120, pillTextWidth + 44));
    const pillX = READING_CARD_WIDTH - 84 - pillWidth;
    ctx.save();
    drawRoundedRect(ctx, pillX, 82, pillWidth, 48, 24);
    ctx.fillStyle = palette.cardFill;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = palette.inkColor;
    ctx.fillText(periodLabel, pillX + 22, 114);
  }

  ctx.fillStyle = palette.inkColor;
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText(truncateCanvasText(ctx, payload.title, 912), 84, 200);

  ctx.fillStyle = palette.mutedColor;
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateCanvasText(ctx, payload.periodLabel, 912), 84, 250);

  if (palette.showEditorialDivider) {
    ctx.fillStyle = palette.cardBorder;
    ctx.fillRect(84, 286, 912, 2);
  } else {
    ctx.fillStyle = palette.cardBorder;
    ctx.fillRect(84, 288, 912, 1.5);
  }

  // 2x2 KPI Grid
  const cardWidth = 438;
  const cardHeight = 258;
  const gap = 36;
  const startX = 84;
  const startY = 328;

  const kpis: Array<{ label: string; value: string }> = [
    {
      label: payload.labels.booksRead,
      value: payload.completedBooks.toLocaleString(payload.locale),
    },
    {
      label: payload.labels.pagesRead,
      value: payload.pagesRead.toLocaleString(payload.locale),
    },
    {
      label: payload.labels.activeDays,
      value: payload.activeDays.toLocaleString(payload.locale),
    },
    {
      label: payload.labels.streak,
      value: payload.longestStreak.toLocaleString(payload.locale),
    },
  ];

  kpis.forEach((kpi, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = startX + col * (cardWidth + gap);
    const y = startY + row * (cardHeight + gap);

    ctx.save();
    drawRoundedRect(ctx, x, y, cardWidth, cardHeight, 28);
    ctx.fillStyle = palette.cardFill;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Subtle accent tick inside each KPI card
    ctx.save();
    drawRoundedRect(ctx, x + 36, y + 34, 42, 6, 3);
    ctx.fillStyle = palette.accentBarColor;
    ctx.globalAlpha = 0.82;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = palette.mutedColor;
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, kpi.label, cardWidth - 72), x + 36, y + 86);

    ctx.fillStyle = palette.inkColor;
    ctx.font = '700 76px Georgia, serif';
    ctx.fillText(truncateCanvasText(ctx, kpi.value, cardWidth - 72), x + 36, y + 196);
  });

  // Top Genre & Top Author highlight rows
  let infoY = 930;
  const highlights: Array<{ label: string; value: string | null }> = [
    { label: payload.labels.topGenre, value: payload.topGenre },
    { label: payload.labels.topAuthor, value: payload.topAuthor },
  ];

  for (const item of highlights) {
    if (!item.value) {
      continue;
    }
    ctx.save();
    drawRoundedRect(ctx, 84, infoY, 912, 118, 24);
    ctx.fillStyle = palette.cardFill;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Left vertical indicator
    ctx.save();
    drawRoundedRect(ctx, 100, infoY + 28, 6, 62, 3);
    ctx.fillStyle = palette.accentBarColor;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = palette.mutedColor;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, item.label, 830), 120, infoY + 46);

    ctx.fillStyle = palette.inkColor;
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, item.value, 830), 120, infoY + 90);
    infoY += 140;
  }

  // Footer intensity strip across full inner card width (x = 84 to 996)
  const stripY = 1222;
  const stripCount = 12;
  const stripGap = 10;
  const stripTotalWidth = 912;
  const stripWidth = (stripTotalWidth - stripGap * (stripCount - 1)) / stripCount;
  for (let i = 0; i < stripCount; i += 1) {
    ctx.save();
    ctx.globalAlpha = 0.24 + ((i % 5) + 1) * 0.15;
    drawRoundedRect(ctx, 84 + i * (stripWidth + stripGap), stripY, stripWidth, 22, 8);
    ctx.fillStyle = palette.stripColor;
    ctx.fill();
    ctx.restore();
  }

  return true;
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
