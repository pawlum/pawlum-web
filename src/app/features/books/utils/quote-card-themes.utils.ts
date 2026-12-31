export type QuoteCardStyleId = 'editorial-light' | 'editorial-dark' | 'cover-tint' | 'warm-paper';

export const QUOTE_CARD_STYLE_IDS: readonly QuoteCardStyleId[] = [
  'editorial-light',
  'editorial-dark',
  'cover-tint',
  'warm-paper',
] as const;

export type QuoteCardAspectRatio = '1:1' | '4:5' | '9:16';

export const QUOTE_CARD_ASPECT_RATIOS: readonly QuoteCardAspectRatio[] = [
  '1:1',
  '4:5',
  '9:16',
] as const;

export const QUOTE_CARD_DIMENSIONS: Record<
  QuoteCardAspectRatio,
  { readonly width: number; readonly height: number }
> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '9:16': { width: 1080, height: 1920 },
};

export interface QuoteCardPalette {
  readonly id: QuoteCardStyleId;
  readonly background: string;
  readonly cardFill: string;
  readonly cardBorder: string;
  readonly inkColor: string;
  readonly mutedColor: string;
  readonly accentColor: string;
  readonly quoteFontFamily: string;
  readonly showFrameBorder: boolean;
  readonly useGradientOverlay: boolean;
}

/**
 * Resolves a WCAG AA high-contrast palette for the chosen Quote Card style.
 * Falls back cleanly to `fallbackAccentColor` when `coverTintColor` is unavailable.
 */
export function resolveQuoteCardPalette(
  styleId: QuoteCardStyleId,
  coverTintColor?: string | null,
  fallbackAccentColor = '#8b5e3c'
): QuoteCardPalette {
  const safeAccent = fallbackAccentColor.trim() || '#8b5e3c';
  const safeCoverTint = coverTintColor?.trim() || safeAccent;

  switch (styleId) {
    case 'editorial-dark':
      return {
        id: 'editorial-dark',
        background: '#141312',
        cardFill: '#1f1d1b',
        cardBorder: 'rgba(245, 242, 237, 0.16)',
        inkColor: '#f5f2ed',
        mutedColor: '#b8b0a6',
        accentColor: safeAccent,
        quoteFontFamily: 'Georgia, "Times New Roman", serif',
        showFrameBorder: false,
        useGradientOverlay: false,
      };
    case 'cover-tint':
      return {
        id: 'cover-tint',
        background: safeCoverTint,
        cardFill: 'rgba(255, 255, 255, 0.12)',
        cardBorder: 'rgba(255, 255, 255, 0.24)',
        inkColor: '#ffffff',
        mutedColor: 'rgba(255, 255, 255, 0.88)',
        accentColor: '#ffffff',
        quoteFontFamily: 'Georgia, "Times New Roman", serif',
        showFrameBorder: false,
        useGradientOverlay: true,
      };
    case 'warm-paper':
      return {
        id: 'warm-paper',
        background: '#f5efe2',
        cardFill: '#ebe2cf',
        cardBorder: 'rgba(43, 33, 24, 0.22)',
        inkColor: '#2b2118',
        mutedColor: '#665342',
        accentColor: '#9a5b25',
        quoteFontFamily: 'Georgia, "Times New Roman", serif',
        showFrameBorder: true,
        useGradientOverlay: false,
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
        accentColor: safeAccent,
        quoteFontFamily: 'Georgia, "Times New Roman", serif',
        showFrameBorder: false,
        useGradientOverlay: false,
      };
  }
}

export function truncateLine(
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

export function resolveQuoteTypography(
  textLength: number,
  aspectRatio: QuoteCardAspectRatio
): { fontSize: number; lineHeight: number; maxLines: number } {
  const ratioBoost = aspectRatio === '9:16' ? 3 : aspectRatio === '4:5' ? 1 : 0;
  if (textLength <= 110) {
    return { fontSize: 54, lineHeight: 74, maxLines: 7 + ratioBoost };
  }
  if (textLength <= 240) {
    return { fontSize: 44, lineHeight: 62, maxLines: 9 + ratioBoost };
  }
  if (textLength <= 400) {
    return { fontSize: 38, lineHeight: 54, maxLines: 11 + ratioBoost };
  }
  return { fontSize: 33, lineHeight: 46, maxLines: 12 + ratioBoost };
}
