import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthorProfileService } from '../../services/author-profile.service';
import { ExplorePhotoPrefetch } from './explore-page-photo-prefetch.utils';

describe('ExplorePhotoPrefetch', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('cancels a superseded request and aborts active work on destruction', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {});
    const prefetchAuthorPhotos = vi.fn().mockResolvedValue(undefined);
    const controller = new ExplorePhotoPrefetch(
      { prefetchAuthorPhotos } as unknown as AuthorProfileService,
      () => false
    );
    controller.schedule(['First'], 1);
    controller.schedule(['Second'], 2);
    vi.advanceTimersByTime(150);
    expect(prefetchAuthorPhotos).toHaveBeenCalledOnce();
    expect(prefetchAuthorPhotos).toHaveBeenCalledWith(
      ['Second'],
      expect.objectContaining({ maxCount: 2, concurrency: 2, signal: expect.any(AbortSignal) })
    );
    const signal = prefetchAuthorPhotos.mock.calls[0][1].signal as AbortSignal;
    controller.destroy();
    expect(signal.aborted).toBe(true);
    controller.schedule(['Third'], 1);
    vi.runAllTimers();
    expect(prefetchAuthorPhotos).toHaveBeenCalledOnce();
  });
});
