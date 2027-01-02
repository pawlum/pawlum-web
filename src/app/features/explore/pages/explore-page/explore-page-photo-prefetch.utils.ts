import type { AuthorProfileService } from '../../services/author-profile.service';

export class ExplorePhotoPrefetch {
  private photoPrefetchAbortController: AbortController | null = null;
  private photoPrefetchTimerId: ReturnType<typeof setTimeout> | null = null;
  private photoPrefetchIdleId: number | null = null;
  private isDestroyed = false;

  constructor(
    private readonly authorProfileService: AuthorProfileService,
    private readonly isOffline: () => boolean
  ) {}

  destroy(): void {
    this.isDestroyed = true;
    this.cancel();
  }

  schedule(authorNames: readonly string[], maxCount: number): void {
    if (this.isDestroyed || this.isOffline() || authorNames.length === 0) return;
    this.cancel();

    const controller = new AbortController();
    this.photoPrefetchAbortController = controller;

    const run = (): void => {
      this.photoPrefetchIdleId = null;
      this.photoPrefetchTimerId = null;
      if (this.isDestroyed || this.isOffline() || controller.signal.aborted) return;
      void this.authorProfileService.prefetchAuthorPhotos(authorNames, {
        maxCount,
        concurrency: 2,
        signal: controller.signal,
      });
    };

    const win =
      typeof window !== 'undefined'
        ? (window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
          })
        : null;
    if (win?.requestIdleCallback) {
      this.photoPrefetchIdleId = win.requestIdleCallback(run, { timeout: 1_500 });
    } else {
      this.photoPrefetchTimerId = setTimeout(run, 150);
    }
  }

  cancel(): void {
    if (this.photoPrefetchIdleId !== null && typeof window !== 'undefined') {
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      win.cancelIdleCallback?.(this.photoPrefetchIdleId);
      this.photoPrefetchIdleId = null;
    }
    if (this.photoPrefetchTimerId !== null) {
      clearTimeout(this.photoPrefetchTimerId);
      this.photoPrefetchTimerId = null;
    }
    this.photoPrefetchAbortController?.abort();
    this.photoPrefetchAbortController = null;
  }
}
