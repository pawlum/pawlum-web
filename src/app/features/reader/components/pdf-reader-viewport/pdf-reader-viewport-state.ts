import {
  DestroyRef,
  Directive,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import type { EbookReaderTheme } from '@core/models/app-preferences.model';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import {
  PdfZoomMode,
  ReaderLoadError,
  ReaderLocationState,
  ReaderTextSelection,
  ReaderTocItem,
} from '../../models/reader.model';
import { LoadedPdfHandle, resolvePdfThemeFilter } from '../../utils/pdf-reader-helpers.utils';
import {
  capturePdfTextSelection,
  observePdfContainerResize,
} from '../../utils/pdf-reader-render.utils';

@Directive()
export abstract class PdfReaderViewportState {
  protected abstract teardownDocument(emitReady?: boolean): void;
  protected abstract mountDocument(rawFile: File | Blob): Promise<void>;
  protected abstract renderPage(
    pageNum: number,
    mode: PdfZoomMode,
    customZoom: number
  ): Promise<void>;
  protected abstract emitSelectionCleared(): void;
  protected abstract formatPageLabel(page: number, total: number): string;

  protected readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly scrollHost = viewChild<ElementRef<HTMLElement>>('scrollHost');
  protected readonly canvasEl = viewChild<ElementRef<HTMLCanvasElement>>('pdfCanvas');
  protected readonly textLayerEl = viewChild<ElementRef<HTMLElement>>('textLayer');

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

  protected pdfjsModule: LoadedPdfHandle['pdfjs'] | null = null;
  protected loadingTask: PDFDocumentLoadingTask | null = null;
  protected pdfDoc: PDFDocumentProxy | null = null;
  protected activeRenderTask: RenderTask | null = null;
  protected activeTextLayer: TextLayer | null = null;
  protected cleanupResizeObserver: (() => void) | null = null;
  protected loadSequence = 0;
  protected renderSequence = 0;
  protected hasEmittedSelection = false;

  protected readonly onDocumentSelectionChange = (): void => {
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
}
