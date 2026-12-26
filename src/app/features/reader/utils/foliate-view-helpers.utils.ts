import type {
  FoliateExcerpt,
  FoliateRelocateDetail,
  FoliateTocItem,
  FoliateViewElement,
} from 'foliate-js/view.js';
import type { EbookReaderPreferences } from '@core/models/app-preferences.model';
import type {
  ReaderColumnSpread,
  ReaderLayoutMode,
  ReaderLoadError,
  ReaderLocationState,
  ReaderSearchMatch,
  ReaderTextSelection,
  ReaderTocItem,
} from '../models/reader.model';
import { buildReaderDocumentCss } from './reader-stylesheet.utils';
import { clampSelectionAnchorRect } from './reader-tap-zone.utils';

export function normalizeEbookFile(rawFile: File | Blob, name: string): File {
  const resolvedName = name || (rawFile instanceof File ? rawFile.name : 'book.epub');
  const lowerName = resolvedName.trim().toLowerCase();

  if (lowerName.endsWith('.kf8')) {
    const hintedName = `${resolvedName.slice(0, -4)}.azw3`;
    return new File([rawFile], hintedName, {
      type: rawFile.type || 'application/vnd.amazon.ebook',
    });
  }

  if (lowerName.endsWith('.azw')) {
    const hintedName = `${resolvedName.slice(0, -4)}.mobi`;
    return new File([rawFile], hintedName, {
      type: rawFile.type || 'application/x-mobipocket-ebook',
    });
  }

  return rawFile instanceof File
    ? rawFile
    : new File([rawFile], resolvedName, {
        type: rawFile.type || 'application/octet-stream',
      });
}

export function detectReflowableTextFormat(
  name: string,
  mimeType?: string
): 'txt' | 'md' | 'html' | null {
  const lowerName = name.trim().toLowerCase();
  if (lowerName.endsWith('.txt')) {
    return 'txt';
  }
  if (lowerName.endsWith('.md') || lowerName.endsWith('.markdown')) {
    return 'md';
  }
  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
    return 'html';
  }

  const lowerMime = (mimeType ?? '').split(';', 1)[0].trim().toLowerCase();
  if (lowerMime === 'text/plain') {
    return 'txt';
  }
  if (lowerMime === 'text/markdown' || lowerMime === 'text/x-markdown') {
    return 'md';
  }
  if (lowerMime === 'text/html' || lowerMime === 'application/xhtml+xml') {
    return 'html';
  }
  return null;
}

export function buildLocationStateFromRelocate(detail: FoliateRelocateDetail): ReaderLocationState {
  return {
    fraction:
      typeof detail.fraction === 'number' && Number.isFinite(detail.fraction)
        ? Math.max(0, Math.min(1, detail.fraction))
        : 0,
    ...(detail.cfi ? { cfi: detail.cfi } : {}),
    ...(detail.tocItem?.label ? { chapterLabel: detail.tocItem.label } : {}),
    ...(detail.tocItem?.href ? { chapterHref: detail.tocItem.href } : {}),
    ...(detail.pageItem?.label ? { pageLabel: detail.pageItem.label } : {}),
    ...(typeof detail.section?.current === 'number'
      ? { sectionIndex: detail.section.current }
      : {}),
  };
}

export function mapFoliateTocItems(items: FoliateTocItem[]): ReaderTocItem[] {
  return items
    .filter((item): item is FoliateTocItem & { href: string } => Boolean(item.href))
    .map((item) => ({
      label: item.label?.trim() || item.href,
      href: item.href,
      ...(item.subitems?.length ? { subitems: mapFoliateTocItems(item.subitems) } : {}),
    }));
}

export function formatFoliateExcerpt(raw: string | FoliateExcerpt): string {
  if (typeof raw === 'string') {
    return raw.trim();
  }
  return `${raw.pre ?? ''}${raw.match ?? ''}${raw.post ?? ''}`.trim();
}

export function mapSearchItemToMatches(item: {
  label?: string;
  cfi?: string;
  excerpt?: string | FoliateExcerpt;
  subitems?: Array<{ cfi: string; excerpt: string | FoliateExcerpt }>;
}): ReaderSearchMatch[] {
  const batch: ReaderSearchMatch[] = [];
  if (item.subitems?.length) {
    for (const sub of item.subitems) {
      batch.push({
        cfi: sub.cfi,
        excerpt: formatFoliateExcerpt(sub.excerpt),
        ...(item.label ? { chapterLabel: item.label } : {}),
      });
    }
  } else if (item.cfi && item.excerpt) {
    batch.push({
      cfi: item.cfi,
      excerpt: formatFoliateExcerpt(item.excerpt),
    });
  }
  return batch;
}

export function classifyReaderLoadError(err: unknown): ReaderLoadError {
  const message = err instanceof Error ? err.message : 'Failed to render eBook.';
  const code = /drm/i.test(message)
    ? 'DRM_PROTECTED'
    : /unsupported/i.test(message)
      ? 'UNSUPPORTED_FORMAT'
      : 'RENDER_FAILED';
  return { code, message };
}

export function applyRendererTypography(
  renderer: FoliateViewElement['renderer'] | undefined,
  prefs: EbookReaderPreferences,
  appIsDark: boolean,
  reducedMotion: boolean
): void {
  if (!renderer) {
    return;
  }
  renderer.setAttribute('margin', `${Math.max(24, prefs.marginPx)}px`);
  if (typeof renderer.setStyles === 'function') {
    renderer.setStyles(buildReaderDocumentCss(prefs, { appIsDark, reducedMotion }));
  }
}

export function applyRendererLayoutAttributes(
  renderer: FoliateViewElement['renderer'] | undefined,
  mode: ReaderLayoutMode,
  maxCols: ReaderColumnSpread,
  reduceMotion: boolean
): void {
  if (!renderer) {
    return;
  }
  renderer.setAttribute('flow', mode === 'scrolled' ? 'scrolled' : 'paginated');
  renderer.setAttribute('max-column-count', String(maxCols));
  if (reduceMotion || mode === 'scrolled') {
    renderer.removeAttribute('animated');
  } else {
    renderer.setAttribute('animated', '');
  }
}

export function teardownFoliateView(
  view: FoliateViewElement | null,
  relocateHandler: ((event: Event) => void) | null,
  loadHandler: ((event: Event) => void) | null,
  hostEl?: HTMLElement | null
): void {
  if (view) {
    if (relocateHandler) {
      view.removeEventListener('relocate', relocateHandler);
    }
    if (loadHandler) {
      view.removeEventListener('load', loadHandler);
    }

    const renderer = view.renderer as
      { destroy?: () => void; remove?: () => void } | null | undefined;

    try {
      view.close();
    } catch {
      // Ignore teardown errors from partially initialized views
    }
    try {
      renderer?.destroy?.();
    } catch {
      // Ignore renderer destroy errors if already torn down by view.close()
    }
    try {
      renderer?.remove?.();
    } catch {
      // Ignore renderer DOM removal errors
    }
    for (const root of [view, view.shadowRoot]) {
      if (!root) {
        continue;
      }
      for (const iframe of Array.from(root.querySelectorAll('iframe'))) {
        iframe.src = 'about:blank';
        iframe.remove();
      }
    }
    try {
      view.book?.destroy?.();
    } catch {
      // Ignore book cleanup errors
    }
    view.replaceChildren?.();
    view.remove();
  }

  hostEl?.replaceChildren?.();
}

export function evictDetachedDocCleanups(
  docCleanups: Map<Document, () => void>,
  docSectionIndex: Map<Document, number>,
  view: FoliateViewElement | null,
  incomingDoc: Document
): void {
  const renderer = view?.renderer as
    { getContents?: () => Array<{ doc?: Document | null }> } | null | undefined;
  const contents = typeof renderer?.getContents === 'function' ? renderer.getContents() : null;
  const activeDocs =
    Array.isArray(contents) && contents.length > 0
      ? new Set(contents.map((item) => item?.doc).filter((d): d is Document => Boolean(d)))
      : null;

  for (const [trackedDoc, cleanup] of docCleanups.entries()) {
    const isDetached =
      trackedDoc === incomingDoc ||
      (activeDocs ? !activeDocs.has(trackedDoc) : trackedDoc.defaultView === null);
    if (isDetached) {
      cleanup();
      docCleanups.delete(trackedDoc);
      docSectionIndex.delete(trackedDoc);
    }
  }
}

export interface CaptureSelectionContext {
  hostEl?: HTMLElement;
  location: ReaderLocationState;
  sectionIndex?: number;
  getCfi?: (sectionIndex: number, range: Range) => string | undefined;
}

export function captureIframeTextSelection(
  doc: Document,
  ctx: CaptureSelectionContext
): ReaderTextSelection | null {
  const selection = doc.getSelection();
  const text = selection?.toString().trim() ?? '';
  if (!selection || selection.rangeCount === 0 || !text) {
    return null;
  }

  const range = selection.getRangeAt(0);
  let rangeRect = range.getBoundingClientRect();
  if (rangeRect.width === 0 && rangeRect.height === 0) {
    const firstClientRect = range.getClientRects()[0];
    if (firstClientRect) {
      rangeRect = firstClientRect;
    }
  }

  const iframeRect = doc.defaultView?.frameElement?.getBoundingClientRect();
  const offsetLeft = iframeRect ? iframeRect.left : 0;
  const offsetTop = iframeRect ? iframeRect.top : 0;

  const viewportWidth =
    typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : ctx.hostEl?.clientWidth || 360;
  const viewportHeight =
    typeof window !== 'undefined' && window.innerHeight > 0
      ? window.innerHeight
      : ctx.hostEl?.clientHeight || 640;

  const anchorRect = clampSelectionAnchorRect(
    {
      top: offsetTop + rangeRect.top,
      left: offsetLeft + rangeRect.left,
      width: rangeRect.width,
      height: rangeRect.height,
    },
    { width: viewportWidth, height: viewportHeight }
  );

  let resolvedCfi = ctx.location.cfi;
  if (typeof ctx.sectionIndex === 'number' && typeof ctx.getCfi === 'function') {
    try {
      const rangeCfi = ctx.getCfi(ctx.sectionIndex, range);
      if (rangeCfi) {
        resolvedCfi = rangeCfi;
      }
    } catch {
      // Fall back to current reader location CFI
    }
  }

  return {
    text,
    ...(resolvedCfi ? { cfi: resolvedCfi } : {}),
    ...(ctx.location.chapterLabel ? { chapterLabel: ctx.location.chapterLabel } : {}),
    progressFraction: ctx.location.fraction,
    anchorRect,
  };
}
