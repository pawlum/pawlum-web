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

export interface QuoteCardPayload {
  readonly quoteText: string;
  readonly commentaryText?: string;
  readonly bookTitle: string;
  readonly bookAuthor: string;
  readonly locationLabel?: string;
  readonly styleId: QuoteCardStyleId;
  readonly aspectRatio: QuoteCardAspectRatio;
  readonly showCoverThumbnail: boolean;
  readonly showLocation: boolean;
  readonly showWatermark: boolean;
  readonly coverTintColor?: string | null;
  readonly fallbackAccentColor?: string;
  readonly coverImage?: HTMLImageElement | null;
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

/**
 * Checks whether a cover source URL can be safely loaded into Canvas while
 * respecting the user's offline-mode preference.
 */
export function canLoadCoverForCanvas(coverSrc: string, offlineMode: boolean): boolean {
  const trimmed = coverSrc.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:image/')) {
    return true;
  }
  if (offlineMode) {
    return false;
  }
  return /^https?:\/\//i.test(trimmed);
}

/**
 * Wraps multi-line text for Canvas rendering and caps lines cleanly with an ellipsis.
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || maxLines <= 0) {
    return [];
  }

  const measure = (value: string): number =>
    typeof ctx.measureText === 'function' ? ctx.measureText(value).width : value.length * 16;

  const lines: string[] = [];
  const paragraphs = normalized.split('\n');

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length > 0 && lines.length < maxLines) {
        lines.push('');
      }
      continue;
    }

    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          if (lines.length >= maxLines) {
            return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
          }
          currentLine = word;
        } else {
          lines.push(truncateSingleToken(word, maxWidth, measure));
          if (lines.length >= maxLines) {
            return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
          }
          currentLine = '';
        }
      }
    }

    if (currentLine) {
      lines.push(currentLine);
      if (lines.length >= maxLines) {
        return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
      }
    }
  }

  return lines.slice(0, maxLines);
}

function truncateSingleToken(
  token: string,
  maxWidth: number,
  measure: (value: string) => number
): string {
  if (measure(token) <= maxWidth) {
    return token;
  }
  let trimmed = token;
  while (trimmed.length > 1 && measure(`${trimmed}…`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function applyEllipsisToLastLine(
  lines: string[],
  maxLines: number,
  maxWidth: number,
  measure: (value: string) => number
): string[] {
  const capped = lines.slice(0, maxLines);
  const lastIndex = capped.length - 1;
  if (lastIndex < 0) {
    return capped;
  }
  let last = capped[lastIndex].replace(/…+$/, '').trimEnd();
  if (!last) {
    return capped;
  }
  while (last.length > 1 && measure(`${last}…`) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  capped[lastIndex] = `${last}…`;
  return capped;
}

function truncateLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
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

function resolveQuoteTypography(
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

/**
 * Renders an editorial Quote Card onto the provided HTML5 Canvas.
 */
export function renderQuoteCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: QuoteCardPayload
): boolean {
  const dimensions = QUOTE_CARD_DIMENSIONS[payload.aspectRatio];
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return false;
  }

  const palette = resolveQuoteCardPalette(
    payload.styleId,
    payload.coverTintColor,
    payload.fallbackAccentColor
  );

  // Base background
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, dimensions.width, dimensions.height);

  // Contrast-safe ambient gradient scrim for Cover Tint style
  if (palette.useGradientOverlay) {
    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(0, 0, dimensions.width, dimensions.height);
      grad.addColorStop(0, 'rgba(15, 13, 12, 0.42)');
      grad.addColorStop(1, 'rgba(15, 13, 12, 0.72)');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = 'rgba(15, 13, 12, 0.56)';
    }
    ctx.fillRect(0, 0, dimensions.width, dimensions.height);
  }

  // Top accent bar
  ctx.fillStyle = palette.accentColor;
  ctx.fillRect(0, 0, dimensions.width, 16);

  const marginX = 96;
  const contentWidth = dimensions.width - marginX * 2;

  // Classic editorial frame for Warm Paper
  if (palette.showFrameBorder) {
    ctx.save();
    drawRoundedRect(ctx, 44, 52, dimensions.width - 88, dimensions.height - 104, 28);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Decorative opening quotation mark + top rule
  const headerY = payload.aspectRatio === '9:16' ? 160 : 120;
  ctx.fillStyle = palette.accentColor;
  ctx.font = `700 108px ${palette.quoteFontFamily}`;
  ctx.fillText('“', marginX - 6, headerY + 46);

  ctx.fillStyle = palette.cardBorder;
  ctx.fillRect(marginX + 76, headerY - 4, contentWidth - 76, 2);

  // Quote body
  const typography = resolveQuoteTypography(payload.quoteText.length, payload.aspectRatio);
  ctx.font = `500 ${typography.fontSize}px ${palette.quoteFontFamily}`;
  const quoteLines = wrapCanvasText(ctx, payload.quoteText, contentWidth, typography.maxLines);

  const footerTop = dimensions.height - (payload.aspectRatio === '9:16' ? 320 : 270);
  const quoteStartY = headerY + 128;
  const availableQuoteHeight = Math.max(240, footerTop - quoteStartY - 48);
  const totalTextHeight = quoteLines.length * typography.lineHeight;
  const verticalOffset = Math.max(0, Math.floor((availableQuoteHeight - totalTextHeight) / 2));

  ctx.fillStyle = palette.inkColor;
  let currentY = quoteStartY + verticalOffset;
  for (const line of quoteLines) {
    ctx.fillText(line, marginX, currentY);
    currentY += typography.lineHeight;
  }

  // Optional commentary line when space allows
  const commentary = payload.commentaryText?.trim();
  if (commentary && currentY + 56 < footerTop) {
    ctx.fillStyle = palette.mutedColor;
    ctx.font = 'italic 500 26px system-ui, -apple-system, sans-serif';
    const commentaryLines = wrapCanvasText(ctx, commentary, contentWidth, 2);
    currentY += 16;
    for (const cLine of commentaryLines) {
      if (currentY >= footerTop - 16) {
        break;
      }
      ctx.fillText(cLine, marginX, currentY);
      currentY += 36;
    }
  }

  // Editorial divider before book metadata footer
  ctx.fillStyle = palette.cardBorder;
  ctx.fillRect(marginX, footerTop, contentWidth, 2);

  const metaY = footerTop + 42;
  let textStartX = marginX;

  // Optional mini cover thumbnail
  if (payload.showCoverThumbnail && payload.coverImage) {
    const thumbW = 92;
    const thumbH = 134;
    ctx.save();
    drawRoundedRect(ctx, marginX, metaY, thumbW, thumbH, 12);
    ctx.clip();
    try {
      ctx.drawImage(payload.coverImage, marginX, metaY, thumbW, thumbH);
    } catch {
      ctx.fillStyle = palette.cardFill;
      ctx.fillRect(marginX, metaY, thumbW, thumbH);
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, marginX, metaY, thumbW, thumbH, 12);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    textStartX = marginX + thumbW + 28;
  }

  const metaWidth = dimensions.width - marginX - textStartX;
  ctx.fillStyle = palette.inkColor;
  ctx.font = '700 34px Georgia, "Times New Roman", serif';
  ctx.fillText(truncateLine(ctx, payload.bookTitle, metaWidth), textStartX, metaY + 40);

  ctx.fillStyle = palette.mutedColor;
  ctx.font = '500 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateLine(ctx, payload.bookAuthor, metaWidth), textStartX, metaY + 82);

  const hasLocation = payload.showLocation && Boolean(payload.locationLabel?.trim());
  if (hasLocation && payload.locationLabel) {
    ctx.fillStyle = palette.accentColor;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      truncateLine(ctx, payload.locationLabel.trim(), metaWidth),
      textStartX,
      metaY + 122
    );
  }

  // Optional Pawlum watermark
  if (payload.showWatermark) {
    ctx.fillStyle = palette.mutedColor;
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    const watermark = 'PAWLUM';
    const watermarkWidth =
      typeof ctx.measureText === 'function' ? ctx.measureText(watermark).width : 120;
    ctx.fillText(watermark, dimensions.width - marginX - watermarkWidth, dimensions.height - 54);
  }

  return true;
}

export function buildQuoteCardFilename(
  bookTitle: string,
  styleId: QuoteCardStyleId,
  aspectRatio: QuoteCardAspectRatio
): string {
  const slug =
    bookTitle
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'card';
  const ratioSlug = aspectRatio.replace(':', 'x');
  return `pawlum-quote-${slug}-${styleId}-${ratioSlug}.png`;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    try {
      canvas.toBlob((result) => resolve(result), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export async function exportQuoteCardPng(
  payload: QuoteCardPayload,
  doc: Document = document
): Promise<boolean> {
  const canvas = doc.createElement('canvas');
  const rendered = renderQuoteCardToCanvas(canvas, payload);
  if (!rendered) {
    return false;
  }

  const filename = buildQuoteCardFilename(payload.bookTitle, payload.styleId, payload.aspectRatio);
  const blob = await canvasToPngBlob(canvas);

  if (blob && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    const link = doc.createElement('a');
    try {
      link.href = objectUrl;
      link.download = filename;
      doc.body?.appendChild(link);
      link.click();
      return true;
    } finally {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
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
