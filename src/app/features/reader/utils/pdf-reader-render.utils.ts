import type { PDFDocumentProxy, PDFPageProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import type { LoadedPdfHandle } from './pdf-reader-helpers.utils';
import {
  computePdfScale,
  encodePdfPageCfi,
  computePdfProgressFraction,
} from './pdf-reader-helpers.utils';
import type { PdfZoomMode, ReaderTextSelection } from '../models/reader.model';
import { clampSelectionAnchorRect } from './reader-tap-zone.utils';

export interface RenderPdfPageParams {
  pdf: PDFDocumentProxy;
  pdfjs: LoadedPdfHandle['pdfjs'];
  pageNum: number;
  mode: PdfZoomMode;
  customZoom: number;
  canvas: HTMLCanvasElement;
  textLayerContainer: HTMLElement;
  hostEl: HTMLElement;
  isCurrent: () => boolean;
  onScaleComputed: (scale: number, cssWidth: number, cssHeight: number) => void;
  onRenderTaskCreated: (task: RenderTask | null) => void;
  onTextLayerCreated: (layer: TextLayer | null) => void;
}

/**
 * Renders a single PDF page onto a DPR-scaled canvas and mounts its aligned selectable TextLayer.
 */
export async function renderPdfPageToCanvas(params: RenderPdfPageParams): Promise<void> {
  const page: PDFPageProxy = await params.pdf.getPage(params.pageNum);
  if (!params.isCurrent()) {
    return;
  }

  const baseViewport = page.getViewport({ scale: 1 });
  const rect = params.hostEl.getBoundingClientRect();
  const scale = computePdfScale({
    mode: params.mode,
    customZoom: params.customZoom,
    baseWidth: baseViewport.width,
    baseHeight: baseViewport.height,
    containerWidth: rect.width || params.hostEl.clientWidth || 360,
    containerHeight: rect.height || params.hostEl.clientHeight || 640,
  });

  const viewport = page.getViewport({ scale });
  const cssWidth = Math.max(1, Math.floor(viewport.width));
  const cssHeight = Math.max(1, Math.floor(viewport.height));
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);

  params.onScaleComputed(scale, cssWidth, cssHeight);
  params.canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
  params.canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
  params.canvas.style.width = `${cssWidth}px`;
  params.canvas.style.height = `${cssHeight}px`;

  const context = params.canvas.getContext('2d');
  if (context) {
    const renderTask = page.render({
      canvas: params.canvas,
      canvasContext: context,
      viewport,
      ...(dpr !== 1 ? { transform: [dpr, 0, 0, dpr, 0, 0] } : {}),
    });
    params.onRenderTaskCreated(renderTask);
    await renderTask.promise;
    params.onRenderTaskCreated(null);
  }

  if (!params.isCurrent()) {
    return;
  }

  params.textLayerContainer.replaceChildren();
  params.textLayerContainer.style.setProperty('--scale-factor', String(viewport.scale));
  params.textLayerContainer.style.setProperty('--total-scale-factor', String(viewport.scale));

  if (typeof params.pdfjs.TextLayer === 'function') {
    const textContent = await page.getTextContent();
    if (!params.isCurrent()) {
      return;
    }
    const textLayer = new params.pdfjs.TextLayer({
      textContentSource: textContent,
      container: params.textLayerContainer,
      viewport,
    });
    params.onTextLayerCreated(textLayer);
    await textLayer.render();
    params.onTextLayerCreated(null);
  }
}

/**
 * Extracts a clamped `ReaderTextSelection` when the browser selection lies inside the PDF text layer.
 */
export function capturePdfTextSelection(
  container: HTMLElement | undefined,
  page: number,
  totalPages: number,
  chapterLabel: string
): ReaderTextSelection | null {
  if (!container || typeof window === 'undefined') {
    return null;
  }
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
    return null;
  }
  const text = sel.toString().trim();
  if (!text) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) {
    return null;
  }
  const rect = range.getBoundingClientRect();
  return {
    text,
    cfi: encodePdfPageCfi(page),
    chapterLabel,
    progressFraction: computePdfProgressFraction(page, Math.max(1, totalPages)),
    anchorRect: clampSelectionAnchorRect(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      { width: window.innerWidth || 360, height: window.innerHeight || 640 }
    ),
  };
}

/**
 * Attaches a RAF-throttled `ResizeObserver` that notifies when container size changes by > 4px.
 */
export function observePdfContainerResize(
  host: HTMLElement,
  onResize: () => void
): (() => void) | null {
  if (typeof ResizeObserver === 'undefined') {
    return null;
  }
  let lastW = 0;
  let lastH = 0;
  let rafId: number | null = null;
  const observer = new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (!rect) {
      return;
    }
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (Math.abs(width - lastW) <= 4 && Math.abs(height - lastH) <= 4) {
      return;
    }
    lastW = width;
    lastH = height;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        onResize();
      });
    } else {
      onResize();
    }
  });
  observer.observe(host);
  return () => {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    observer.disconnect();
  };
}
