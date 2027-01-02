import { wrapCanvasText } from './quote-card-text.utils';
export { wrapCanvasText } from './quote-card-text.utils';
import {
  QUOTE_CARD_DIMENSIONS,
  resolveQuoteCardPalette,
  truncateLine,
  drawRoundedRect,
  resolveQuoteTypography,
} from './quote-card-themes.utils';
import type { QuoteCardAspectRatio, QuoteCardStyleId } from './quote-card-themes.utils';
export {
  QUOTE_CARD_STYLE_IDS,
  QUOTE_CARD_ASPECT_RATIOS,
  QUOTE_CARD_DIMENSIONS,
  resolveQuoteCardPalette,
} from './quote-card-themes.utils';
export type {
  QuoteCardStyleId,
  QuoteCardAspectRatio,
  QuoteCardPalette,
} from './quote-card-themes.utils';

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
