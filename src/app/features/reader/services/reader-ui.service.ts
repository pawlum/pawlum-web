import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import {
  ComicZoomMode,
  PdfZoomMode,
  ReaderColumnSpread,
  ReaderDrawerTab,
  ReaderLayoutMode,
} from '../models/reader.model';
import {
  createTapHintController,
  exitDocumentFullscreen,
  toggleDocumentFullscreen,
} from '../utils/reader-browser.utils';
import { resolveReaderThemePalette } from '../utils/reader-stylesheet.utils';

@Injectable()
export class ReaderUiService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly themeService = inject(ThemeService);

  private readonly tapHint = createTapHintController(this.document, this.destroyRef);
  private readonly openedDrawers = signal<ReadonlySet<ReaderDrawerTab>>(new Set());
  private hasCheckedTapHint = false;

  readonly hudVisible = signal<boolean>(true);
  readonly showTapHint = this.tapHint.visible;
  readonly activeDrawer = signal<ReaderDrawerTab | null>(null);
  readonly hasOpenedToc = computed(() => this.openedDrawers().has('toc'));
  readonly hasOpenedSearch = computed(() => this.openedDrawers().has('search'));
  readonly hasOpenedBookmarks = computed(() => this.openedDrawers().has('bookmarks'));
  readonly hasOpenedAppearance = computed(() => this.openedDrawers().has('appearance'));
  readonly comicZoom = signal<ComicZoomMode>('fit-page');
  readonly pdfZoomMode = signal<PdfZoomMode>('fit-width');
  readonly pdfZoomScale = signal<number>(1);
  readonly pdfRenderedScale = signal<number>(1);
  readonly displayedPdfZoomScale = computed<number>(() =>
    this.pdfZoomMode() === 'custom' ? this.pdfZoomScale() : this.pdfRenderedScale()
  );
  readonly columnSpread = signal<ReaderColumnSpread>(2);
  readonly isFullscreen = signal<boolean>(false);

  readonly layoutMode = computed<ReaderLayoutMode>(
    () => this.appPreferences.readerPreferences().layout
  );
  readonly activeThemePalette = computed(() =>
    resolveReaderThemePalette(
      this.appPreferences.readerPreferences().theme,
      this.themeService.isDark()
    )
  );
  readonly reducedMotion = computed<boolean>(
    () => this.appPreferences.reducedMotion() === 'reduce'
  );
  readonly supportsFullscreen = computed<boolean>(() =>
    Boolean(this.document?.documentElement?.requestFullscreen)
  );

  constructor() {
    effect(() => {
      const drawer = this.activeDrawer();
      if (drawer && !untracked(() => this.openedDrawers()).has(drawer)) {
        this.openedDrawers.update((prev) => new Set(prev).add(drawer));
      }
    });
  }

  maybeShowTapHintOnReady(isReady: boolean): void {
    if (isReady && !this.hasCheckedTapHint) {
      this.hasCheckedTapHint = true;
      this.tapHint.showIfUnseen();
    }
  }

  dismissTapHint(): void {
    this.tapHint.dismiss();
  }

  toggleHud(): void {
    this.tapHint.dismiss();
    this.hudVisible.update((prev) => !prev);
  }

  hideHudIfAutoHideEnabled(): void {
    if (!this.appPreferences.readerPreferences().autoHideHud) {
      return;
    }
    if (this.activeDrawer() !== null) {
      return;
    }
    if (this.hudVisible()) {
      this.hudVisible.set(false);
    }
  }

  toggleDrawer(tab: ReaderDrawerTab, onLeaveSearch: () => void): void {
    const current = this.activeDrawer();
    if (current === tab) {
      this.closeDrawer(onLeaveSearch);
      return;
    }
    if (current === 'search') {
      onLeaveSearch();
    }
    this.hudVisible.set(true);
    this.activeDrawer.set(tab);
  }

  closeDrawer(onLeaveSearch: () => void): void {
    if (this.activeDrawer() === 'search') {
      onLeaveSearch();
    }
    this.activeDrawer.set(null);
  }

  toggleComicZoom(): void {
    this.comicZoom.update((prev) => (prev === 'fit-page' ? 'fit-width' : 'fit-page'));
  }

  setPdfZoomMode(mode: PdfZoomMode): void {
    this.pdfZoomMode.set(mode);
  }

  togglePdfZoomMode(): void {
    this.pdfZoomMode.update((prev) => (prev === 'fit-page' ? 'fit-width' : 'fit-page'));
  }

  stepPdfZoom(delta: number): void {
    const base = this.pdfZoomMode() === 'custom' ? this.pdfZoomScale() : this.pdfRenderedScale();
    const next = Math.round(Math.min(2.5, Math.max(0.5, base + delta)) * 100) / 100;
    this.pdfZoomScale.set(next);
    this.pdfZoomMode.set('custom');
  }

  resetPdfZoom(): void {
    this.pdfZoomScale.set(1);
    this.pdfZoomMode.set('fit-width');
  }

  toggleLayoutMode(): void {
    const next: ReaderLayoutMode = this.layoutMode() === 'paginated' ? 'scrolled' : 'paginated';
    this.appPreferences.updateReaderPreferences({ layout: next });
  }

  toggleColumnSpread(): void {
    this.columnSpread.update((prev) => (prev === 2 ? 1 : 2));
  }

  async toggleFullscreen(): Promise<void> {
    await toggleDocumentFullscreen(this.document);
  }

  syncFullscreenState(): void {
    this.isFullscreen.set(Boolean(this.document?.fullscreenElement));
  }

  exitFullscreenIfActive(): void {
    exitDocumentFullscreen(this.document);
  }
}
