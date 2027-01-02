import { ReadingCardPalette, ReadingCardStyleId } from './reading-card-export.utils';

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

export function drawRoundedRect(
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

export function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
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
