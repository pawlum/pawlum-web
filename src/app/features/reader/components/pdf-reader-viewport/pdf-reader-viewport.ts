import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import { I18nService } from '@core/i18n/i18n.service';
import type { EbookReaderTheme } from '@core/models/app-preferences.model';
import {
  PdfZoomMode,
  ReaderLoadError,
  ReaderLocationState,
  ReaderSearchMatch,
  ReaderTextSelection,
  ReaderTocItem,
  ReaderViewportHandle,
} from '../../models/reader.model';
import {
  LoadedPdfHandle,
  clampPdfPage,
  classifyPdfLoadError,
  computePdfProgressFraction,
  encodePdfPageCfi,
  flattenPdfOutline,
  loadPdfDocument,
  parsePdfPageCfi,
  pdfPageFromFraction,
  resolvePdfThemeFilter,
  searchPdfDocument,
} from '../../utils/pdf-reader-helpers.utils';
import {
  capturePdfTextSelection,
  observePdfContainerResize,
  renderPdfPageToCanvas,
} from '../../utils/pdf-reader-render.utils';
import { hasActiveSelectionText, resolveReaderTapZone } from '../../utils/reader-tap-zone.utils';

@Component({
  selector: 'app-pdf-reader-viewport',
  standalone: true,
  templateUrl: './pdf-reader-viewport.html',
  styleUrl: './pdf-reader-viewport.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-full w-full overflow-hidden' },
})
export class PdfReaderViewportComponent implements ReaderViewportHandle {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  private readonly scrollHost = viewChild<ElementRef<HTMLElement>>('scrollHost');
  private readonly canvasEl = viewChild<ElementRef<HTMLCanvasElement>>('pdfCanvas');
  private readonly textLayerEl = viewChild<ElementRef<HTMLElement>>('textLayer');

  readonly file = input<File | Blob | null>(null);
  readonly fileName = input<string>('document.pdf');
  readonly initialLocation = input<string | null>(null);
  readonly initialFraction = input<number | null>(null);
  readonly zoomMode = input<PdfZoomMode>('fit-width');
  readonly customZoom = input<number>(1);
  readonly reducedMotion = input<boolean>(false);
  readonly readerTheme = input<EbookReaderTheme>('paper');
  readonly appIsDark = input<boolean>(false);

  readonly locationChanged = output<ReaderLocationState>();
  readonly tocLoaded = output<ReaderTocItem[]>();
  readonly loadFailed = output<ReaderLoadError>();
  readonly readyChanged = output<boolean>();
  readonly centerTapped = output<void>();
  readonly pageTurned = output<void>();
  readonly viewportKeyDown = output<KeyboardEvent>();
  readonly textSelectionChanged = output<ReaderTextSelection | null>();
  readonly effectiveScaleChanged = output<number>();

  readonly isReady = signal<boolean>(false);
  readonly isFixedLayout = signal<boolean>(true);
  readonly currentPage = signal<number>(1);
  readonly totalPages = signal<number>(0);
  readonly isRendering = signal<boolean>(false);
  readonly pageWidthPx = signal<number>(0);
  readonly pageHeightPx = signal<number>(0);

  protected readonly themeFilter = computed<string>(() =>
    resolvePdfThemeFilter(this.readerTheme(), this.appIsDark())
  );
  protected readonly pageBadgeText = computed<string>(() =>
    this.formatPageLabel(this.currentPage(), Math.max(1, this.totalPages()))
  );

  private pdfjsModule: LoadedPdfHandle['pdfjs'] | null = null;
  private loadingTask: PDFDocumentLoadingTask | null = null;
  private pdfDoc: PDFDocumentProxy | null = null;
  private activeRenderTask: RenderTask | null = null;
  private activeTextLayer: TextLayer | null = null;
  private cleanupResizeObserver: (() => void) | null = null;
  private loadSequence = 0;
  private renderSequence = 0;
  private hasEmittedSelection = false;

  private readonly onDocumentSelectionChange = (): void => {
    const captured = capturePdfTextSelection(
      this.textLayerEl()?.nativeElement,
      this.currentPage(),
      this.totalPages(),
      this.formatPageLabel(this.currentPage(), Math.max(1, this.totalPages()))
    );
    if (!captured) {
      this.emitSelectionCleared();
      return;
    }
    this.hasEmittedSelection = true;
    this.textSelectionChanged.emit(captured);
  };

  constructor() {
    effect(() => {
      const currentFile = this.file();
      if (!currentFile) {
        this.teardownDocument();
        return;
      }
      void this.mountDocument(currentFile);
    });
    effect(() => {
      const page = this.currentPage();
      const mode = this.zoomMode();
      const custom = this.customZoom();
      if (this.isReady() && this.pdfDoc) {
        void this.renderPage(page, mode, custom);
      }
    });
    effect(() => {
      const host = this.scrollHost()?.nativeElement;
      this.cleanupResizeObserver?.();
      this.cleanupResizeObserver = host
        ? observePdfContainerResize(host, () => {
            if (this.zoomMode() !== 'custom' && this.isReady() && this.pdfDoc) {
              void this.renderPage(this.currentPage(), this.zoomMode(), this.customZoom());
            }
          })
        : null;
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('selectionchange', this.onDocumentSelectionChange);
    }
    this.destroyRef.onDestroy(() => {
      this.loadSequence++;
      this.renderSequence++;
      if (typeof document !== 'undefined') {
        document.removeEventListener('selectionchange', this.onDocumentSelectionChange);
      }
      this.cleanupResizeObserver?.();
      this.cleanupResizeObserver = null;
      this.teardownDocument(false);
    });
  }

  async next(): Promise<void> {
    if (this.pdfDoc) {
      await this.goToPage(this.currentPage() + 1);
    }
  }
  async prev(): Promise<void> {
    if (this.pdfDoc) {
      await this.goToPage(this.currentPage() - 1);
    }
  }
  async goTo(target: string): Promise<void> {
    const parsed = parsePdfPageCfi(target);
    if (parsed !== null) {
      await this.goToPage(parsed);
    }
  }
  async goToFraction(fraction: number): Promise<void> {
    if (this.totalPages() >= 1) {
      await this.goToPage(pdfPageFromFraction(fraction, this.totalPages()));
    }
  }
  async *searchStream(query: string, signal?: AbortSignal): AsyncGenerator<ReaderSearchMatch[]> {
    if (!this.pdfDoc) {
      return;
    }
    for await (const batch of searchPdfDocument(this.pdfDoc, query, signal)) {
      yield batch;
    }
  }
  clearSearch(): void {
    // Stateless PDF search without persistent highlight overlays.
  }
  clearSelection(): void {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // Ignore selection clearing errors
    }
    this.emitSelectionCleared();
  }

  protected onHostClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, select, [role="button"]')) {
      return;
    }
    const activeText = typeof window !== 'undefined' ? window.getSelection()?.toString() : '';
    const hostEl = this.scrollHost()?.nativeElement;
    if (hasActiveSelectionText(activeText) || !hostEl) {
      return;
    }
    const rect = hostEl.getBoundingClientRect();
    const zone = resolveReaderTapZone({
      clientX: event.clientX,
      viewportLeft: rect.left,
      viewportWidth: rect.width || hostEl.clientWidth || 1,
      layoutMode: 'paginated',
      isFixedLayout: true,
    });
    if (zone === 'prev') {
      this.pageTurned.emit();
      void this.prev();
    } else if (zone === 'next') {
      this.pageTurned.emit();
      void this.next();
    } else {
      this.centerTapped.emit();
    }
  }

  private async goToPage(pageNumber: number): Promise<void> {
    const total = this.totalPages();
    if (total < 1) {
      return;
    }
    const target = clampPdfPage(pageNumber, total);
    this.emitSelectionCleared();
    if (target === this.currentPage()) {
      return;
    }
    this.currentPage.set(target);
    const hostEl = this.scrollHost()?.nativeElement;
    if (hostEl) {
      if (typeof hostEl.scrollTo === 'function') {
        hostEl.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        hostEl.scrollTop = 0;
      }
    }
    this.emitLocation(target, total);
  }

  private async mountDocument(rawFile: File | Blob): Promise<void> {
    const seq = ++this.loadSequence;
    this.teardownDocument();
    try {
      const loaded = await loadPdfDocument(rawFile);
      if (seq !== this.loadSequence) {
        await loaded.loadingTask.destroy?.().catch(() => undefined);
        return;
      }
      this.pdfjsModule = loaded.pdfjs;
      this.loadingTask = loaded.loadingTask;
      this.pdfDoc = loaded.pdf;

      const numPages = Math.max(1, loaded.pdf.numPages || 1);
      this.totalPages.set(numPages);
      const parsedCfi = parsePdfPageCfi(untracked(() => this.initialLocation()));
      const initialFrac = untracked(() => this.initialFraction());
      const startPage =
        parsedCfi !== null
          ? clampPdfPage(parsedCfi, numPages)
          : initialFrac !== null
            ? pdfPageFromFraction(initialFrac, numPages)
            : 1;

      this.currentPage.set(startPage);
      this.isReady.set(true);
      this.readyChanged.emit(true);
      this.emitLocation(startPage, numPages);

      const toc = await flattenPdfOutline(loaded.pdf);
      if (seq === this.loadSequence) {
        this.tocLoaded.emit(toc);
      }
    } catch (error: unknown) {
      if (seq !== this.loadSequence) {
        return;
      }
      this.teardownDocument();
      this.loadFailed.emit(classifyPdfLoadError(error));
    }
  }

  private async renderPage(pageNum: number, mode: PdfZoomMode, customZoom: number): Promise<void> {
    const canvas = this.canvasEl()?.nativeElement;
    const textLayerContainer = this.textLayerEl()?.nativeElement;
    const hostEl = this.scrollHost()?.nativeElement;
    if (!this.pdfDoc || !this.pdfjsModule || !canvas || !textLayerContainer || !hostEl) {
      return;
    }
    const seq = ++this.renderSequence;
    this.cancelActiveRender();
    this.isRendering.set(true);
    try {
      await renderPdfPageToCanvas({
        pdf: this.pdfDoc,
        pdfjs: this.pdfjsModule,
        pageNum,
        mode,
        customZoom,
        canvas,
        textLayerContainer,
        hostEl,
        isCurrent: () => seq === this.renderSequence,
        onScaleComputed: (scale, w, h) => {
          this.pageWidthPx.set(w);
          this.pageHeightPx.set(h);
          this.effectiveScaleChanged.emit(scale);
        },
        onRenderTaskCreated: (task) => (this.activeRenderTask = task),
        onTextLayerCreated: (layer) => (this.activeTextLayer = layer),
      });
    } catch (error: unknown) {
      if (seq !== this.renderSequence) {
        return;
      }
      const name =
        error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
          ? error.name
          : '';
      if (name !== 'RenderingCancelledException' && name !== 'AbortException') {
        this.loadFailed.emit(classifyPdfLoadError(error));
      }
    } finally {
      if (seq === this.renderSequence) {
        this.isRendering.set(false);
      }
    }
  }

  private cancelActiveRender(): void {
    try {
      this.activeRenderTask?.cancel();
    } catch {
      // Ignore already cancelled tasks
    }
    this.activeRenderTask = null;
    try {
      this.activeTextLayer?.cancel();
    } catch {
      // Ignore already cancelled text layers
    }
    this.activeTextLayer = null;
  }

  private teardownDocument(emitReady = true): void {
    this.cancelActiveRender();
    this.emitSelectionCleared();
    const task = this.loadingTask;
    this.loadingTask = null;
    this.pdfDoc = null;
    this.pdfjsModule = null;
    if (task) {
      void task.destroy?.().catch(() => undefined);
    }
    this.totalPages.set(0);
    this.currentPage.set(1);
    this.isReady.set(false);
    if (emitReady) {
      this.readyChanged.emit(false);
    }
  }

  private formatPageLabel(page: number, total: number): string {
    return this.i18n
      .t()
      .reader.pdfPageLabel.replace('{current}', String(page))
      .replace('{total}', String(total));
  }

  private emitLocation(page: number, total: number): void {
    this.locationChanged.emit({
      cfi: encodePdfPageCfi(page),
      fraction: computePdfProgressFraction(page, total),
      chapterLabel: this.formatPageLabel(page, total),
      pageLabel: `${page} / ${total}`,
      sectionIndex: page - 1,
    });
  }

  private emitSelectionCleared(): void {
    if (this.hasEmittedSelection) {
      this.hasEmittedSelection = false;
      this.textSelectionChanged.emit(null);
    }
  }
}
