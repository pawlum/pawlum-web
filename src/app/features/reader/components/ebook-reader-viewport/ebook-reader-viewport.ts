import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { FoliateViewElement } from 'foliate-js/view.js';
import { I18nService } from '../../../../core/i18n/i18n.service';
import {
  DEFAULT_EBOOK_READER_PREFERENCES,
  EbookReaderPreferences,
} from '../../../../core/models/app-preferences.model';
import {
  ComicZoomMode,
  ReaderColumnSpread,
  ReaderLayoutMode,
  ReaderLoadError,
  ReaderLocationState,
  ReaderSearchMatch,
  ReaderTextSelection,
  ReaderTocItem,
} from '../../models/reader.model';
import { mountFoliateBook } from '../../utils/foliate-mount.utils';
import {
  applyRendererLayoutAttributes,
  applyRendererTypography,
  captureIframeTextSelection,
  classifyReaderLoadError,
  evictDetachedDocCleanups,
  mapSearchItemToMatches,
  teardownFoliateView,
} from '../../utils/foliate-view-helpers.utils';
import {
  bindIframeDocumentEvents,
  isReaderLayoutScrolled,
} from '../../utils/reader-iframe-gestures.utils';
import { resolveReaderTapZone } from '../../utils/reader-tap-zone.utils';

@Component({
  selector: 'app-ebook-reader-viewport',
  standalone: true,
  templateUrl: './ebook-reader-viewport.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block h-full w-full overflow-hidden',
  },
})
export class EbookReaderViewportComponent {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  private readonly viewportHost = viewChild<ElementRef<HTMLElement>>('viewportHost');

  readonly file = input<File | Blob | null>(null);
  readonly fileName = input<string>('book.epub');
  readonly initialLocation = input<string | null>(null);
  readonly initialFraction = input<number | null>(null);
  readonly comicZoom = input<ComicZoomMode>('fit-page');
  readonly layoutMode = input<ReaderLayoutMode>('paginated');
  readonly maxColumnCount = input<ReaderColumnSpread>(2);
  readonly reducedMotion = input<boolean>(false);
  readonly readerPreferences = input<EbookReaderPreferences>(DEFAULT_EBOOK_READER_PREFERENCES);
  readonly appIsDark = input<boolean>(false);

  readonly locationChanged = output<ReaderLocationState>();
  readonly tocLoaded = output<ReaderTocItem[]>();
  readonly loadFailed = output<ReaderLoadError>();
  readonly readyChanged = output<boolean>();
  readonly centerTapped = output<void>();
  readonly pageTurned = output<void>();
  readonly userScrolled = output<void>();
  readonly iframeKeyDown = output<KeyboardEvent>();
  readonly textSelectionChanged = output<ReaderTextSelection | null>();

  readonly isReady = signal<boolean>(false);
  readonly isFixedLayout = signal<boolean>(false);
  readonly location = signal<ReaderLocationState>({ fraction: 0 });
  readonly toc = signal<ReaderTocItem[]>([]);
  readonly error = signal<ReaderLoadError | null>(null);

  private viewElement: FoliateViewElement | null = null;
  private relocateHandler: ((event: Event) => void) | null = null;
  private loadHandler: ((event: Event) => void) | null = null;
  private readonly docCleanups = new Map<Document, () => void>();
  private readonly docSectionIndex = new Map<Document, number>();
  private hasEmittedSelection = false;
  private lastSwipeAt = 0;
  private loadSequence = 0;

  constructor() {
    effect(() => {
      const currentFile = this.file();
      const currentName = this.fileName();
      const hostEl = this.viewportHost()?.nativeElement;
      if (!hostEl) {
        return;
      }

      if (!currentFile) {
        this.teardownView();
        return;
      }

      void this.mountBook(currentFile, currentName, hostEl);
    });

    effect(() => {
      const zoom = this.comicZoom();
      if (this.isFixedLayout() && this.viewElement?.renderer) {
        this.viewElement.renderer.setAttribute('zoom', zoom);
      }
    });

    effect(() => {
      const mode = this.layoutMode();
      const cols = this.maxColumnCount();
      const reduceMotion = this.reducedMotion();
      const prefs = this.readerPreferences();
      const appIsDark = this.appIsDark();
      if (this.isReady() && !this.isFixedLayout()) {
        applyRendererLayoutAttributes(this.viewElement?.renderer, mode, cols, reduceMotion);
        applyRendererTypography(this.viewElement?.renderer, prefs, appIsDark, reduceMotion);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.loadSequence++;
      this.teardownView(false);
    });
  }

  async next(): Promise<void> {
    await this.viewElement?.next();
  }

  async prev(): Promise<void> {
    await this.viewElement?.prev();
  }

  async goLeft(): Promise<void> {
    await this.viewElement?.goLeft();
  }

  async goRight(): Promise<void> {
    await this.viewElement?.goRight();
  }

  async goTo(target: string | number | { fraction: number }): Promise<void> {
    await this.viewElement?.goTo(target);
  }

  async goToFraction(fraction: number): Promise<void> {
    await this.viewElement?.goToFraction(Math.max(0, Math.min(1, fraction)));
  }

  async search(query: string): Promise<ReaderSearchMatch[]> {
    const matches: ReaderSearchMatch[] = [];
    for await (const batch of this.searchStream(query)) {
      matches.push(...batch);
    }
    return matches;
  }

  async *searchStream(query: string, signal?: AbortSignal): AsyncGenerator<ReaderSearchMatch[]> {
    const view = this.viewElement;
    const trimmed = query.trim();
    if (!view || !trimmed) {
      view?.clearSearch();
      return;
    }

    for await (const item of view.search({ query: trimmed })) {
      if (signal?.aborted || item === 'done') {
        break;
      }
      const batch = mapSearchItemToMatches(item);
      if (batch.length > 0) {
        yield batch;
      }
    }
  }

  clearSearch(): void {
    this.viewElement?.clearSearch();
  }

  setComicZoom(mode: ComicZoomMode): void {
    if (this.isFixedLayout() && this.viewElement?.renderer) {
      this.viewElement.renderer.setAttribute('zoom', mode);
    }
  }

  clearSelection(): void {
    for (const trackedDoc of this.docCleanups.keys()) {
      try {
        trackedDoc.getSelection()?.removeAllRanges();
      } catch {
        // Ignore detached iframe selection errors
      }
    }
    this.emitSelectionCleared();
  }

  private async mountBook(rawFile: File | Blob, name: string, hostEl: HTMLElement): Promise<void> {
    const seq = ++this.loadSequence;
    this.teardownView();
    this.error.set(null);

    try {
      const mounted = await mountFoliateBook({
        rawFile,
        name,
        hostEl,
        seq,
        isCurrentSeq: (s) => s === this.loadSequence,
        comicZoom: () => untracked(() => this.comicZoom()),
        initialLocation: () => untracked(() => this.initialLocation()),
        initialFraction: () => untracked(() => this.initialFraction()),
        onViewCreated: (view, onRelocate, onLoad) => {
          this.viewElement = view;
          this.relocateHandler = onRelocate;
          this.loadHandler = onLoad;
        },
        onLocationUpdated: (nextState, emitChanged, reason) => {
          this.location.set(nextState);
          if (emitChanged) {
            this.locationChanged.emit(nextState);
            // Reflow can keep the same text selected while moving the viewport to its anchor.
            if (reason !== 'anchor') {
              this.emitSelectionCleared();
            }
          }
        },
        onDocLoaded: (doc, index) => {
          if (typeof index === 'number') {
            this.docSectionIndex.set(doc, index);
          }
          this.bindIframeEvents(doc);
        },
        onFixedLayoutDetected: (fixed) => this.isFixedLayout.set(fixed),
        onTocLoaded: (toc) => {
          this.toc.set(toc);
          this.tocLoaded.emit(toc);
        },
        onStaleTeardown: () => this.teardownView(),
      });
      if (!mounted) {
        return;
      }
      this.isReady.set(true);
      this.readyChanged.emit(true);
    } catch (err: unknown) {
      if (seq !== this.loadSequence) {
        return;
      }
      this.teardownView();
      const loadError = classifyReaderLoadError(err);
      this.error.set(loadError);
      this.loadFailed.emit(loadError);
    }
  }

  private teardownView(emitReady = true): void {
    for (const cleanup of this.docCleanups.values()) {
      cleanup();
    }
    this.docCleanups.clear();
    this.docSectionIndex.clear();
    this.emitSelectionCleared();

    teardownFoliateView(
      this.viewElement,
      this.relocateHandler,
      this.loadHandler,
      this.viewportHost()?.nativeElement
    );
    this.viewElement = null;
    this.relocateHandler = null;
    this.loadHandler = null;
    this.isReady.set(false);
    this.isFixedLayout.set(false);
    if (emitReady) {
      this.readyChanged.emit(false);
    }
  }

  private bindIframeEvents(doc: Document): void {
    evictDetachedDocCleanups(this.docCleanups, this.docSectionIndex, this.viewElement, doc);

    const cleanup = bindIframeDocumentEvents(doc, {
      isScrolledMode: () => isReaderLayoutScrolled(this.layoutMode()),
      isFixedLayout: () => this.isFixedLayout(),
      getViewportHost: () => this.viewportHost()?.nativeElement,
      onIframeKeyDown: (event) => this.iframeKeyDown.emit(event),
      onPageTurn: (direction) => {
        this.pageTurned.emit();
        void (direction === 'next' ? this.next() : this.prev());
      },
      onCenterTap: () => this.centerTapped.emit(),
      onUserScroll: () => {
        this.emitSelectionCleared();
        this.userScrolled.emit();
      },
      onTapAtPoint: (clientX, iframeLeft) => this.handleTapAtPoint(clientX, iframeLeft),
      onSelectionCaptured: (selectedDoc) => this.handleSelectionCaptured(selectedDoc),
      onSelectionCleared: () => this.emitSelectionCleared(),
    });

    this.docCleanups.set(doc, cleanup);
  }

  private handleSelectionCaptured(doc: Document): void {
    const view = this.viewElement;
    const captured = captureIframeTextSelection(doc, {
      hostEl: this.viewportHost()?.nativeElement,
      location: this.location(),
      sectionIndex: this.docSectionIndex.get(doc),
      getCfi:
        typeof view?.getCFI === 'function'
          ? (index, range) => view.getCFI?.(index, range)
          : undefined,
    });
    if (!captured) {
      this.emitSelectionCleared();
      return;
    }
    this.hasEmittedSelection = true;
    this.textSelectionChanged.emit(captured);
  }

  private emitSelectionCleared(): void {
    if (!this.hasEmittedSelection) {
      return;
    }
    this.hasEmittedSelection = false;
    this.textSelectionChanged.emit(null);
  }

  protected onHostClick(event: MouseEvent): void {
    if (Date.now() - this.lastSwipeAt < 350) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, select, [role="button"]')) {
      return;
    }
    this.handleTapAtPoint(event.clientX, null);
  }

  private handleTapAtPoint(clientX: number, iframeLeft: number | null): void {
    const hostEl = this.viewportHost()?.nativeElement;
    if (!hostEl) {
      return;
    }
    const hostRect = hostEl.getBoundingClientRect();
    const zone = resolveReaderTapZone({
      clientX,
      viewportLeft: hostRect.left,
      viewportWidth: hostRect.width || hostEl.clientWidth || 1,
      iframeLeft,
      layoutMode: this.layoutMode(),
      isFixedLayout: this.isFixedLayout(),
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
}
