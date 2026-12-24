import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { ImageOptimizerService } from './image-optimizer.service';

describe('ImageOptimizerService', () => {
  let service: ImageOptimizerService;
  const originalImage = globalThis.Image;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  beforeEach(() => {
    service = TestBed.inject(ImageOptimizerService);
  });

  afterEach(() => {
    globalThis.Image = originalImage;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
    vi.restoreAllMocks();
  });

  it('should reject unsupported image MIME types and SVG extensions', async () => {
    const gifFile = new File(['gif-bytes'], 'cover.gif', { type: 'image/gif' });
    await expect(service.optimize(gifFile)).rejects.toThrow(
      'Unsupported image format. Use JPEG, PNG, WebP, or AVIF.'
    );

    const svgFile = new File(['<svg></svg>'], 'cover.svg', { type: 'image/png' });
    await expect(service.optimize(svgFile)).rejects.toThrow(
      'Unsupported image format. Use JPEG, PNG, WebP, or AVIF.'
    );
  });

  it('should reject files larger than 10MB', async () => {
    const hugeFile = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(hugeFile, 'size', { value: 11 * 1024 * 1024 });

    await expect(service.optimize(hugeFile)).rejects.toThrow(
      'Image exceeds the maximum allowed size of 10MB.'
    );
  });

  it('should resize oversized images proportionally and encode PNG uploads as WebP', async () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-cover');
    URL.revokeObjectURL = vi.fn();

    class MockImage {
      naturalWidth = 800;
      naturalHeight = 1600;
      width = 800;
      height = 1600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    globalThis.Image = MockImage as unknown as typeof Image;

    const drawImage = vi.fn();
    const toDataURL = vi.fn().mockReturnValue('data:image/webp;base64,optimized');
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage }),
      toDataURL,
    } as unknown as HTMLCanvasElement;

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return mockCanvas;
      }
      return document.createElement(tagName);
    });

    const pngFile = new File(['png-bytes'], 'cover.png', { type: 'image/png' });
    const result = await service.optimize(pngFile);

    expect(result).toBe('data:image/webp;base64,optimized');
    expect(mockCanvas.width).toBe(180);
    expect(mockCanvas.height).toBe(360);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(toDataURL).toHaveBeenCalledWith('image/webp', 0.7);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-cover');
  });

  it('should dynamically apply updated coverMaxDimension and coverQuality preferences', async () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.updatePreferences({ coverMaxDimension: 600, coverQuality: 0.9 });

    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-dynamic');
    URL.revokeObjectURL = vi.fn();

    class MockImage {
      naturalWidth = 1000;
      naturalHeight = 2000;
      width = 1000;
      height = 2000;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    globalThis.Image = MockImage as unknown as typeof Image;

    const drawImage = vi.fn();
    const toDataURL = vi.fn().mockReturnValue('data:image/webp;base64,highres');
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage }),
      toDataURL,
    } as unknown as HTMLCanvasElement;

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return mockCanvas;
      }
      return document.createElement(tagName);
    });

    const pngFile = new File(['png-bytes'], 'cover.png', { type: 'image/png' });
    const result = await service.optimize(pngFile);

    expect(result).toBe('data:image/webp;base64,highres');
    expect(mockCanvas.width).toBe(300);
    expect(mockCanvas.height).toBe(600);
    expect(toDataURL).toHaveBeenCalledWith('image/webp', 0.9);
  });

  describe('optimizeRemoteUrl', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('rejects non-HTTPS remote URLs', async () => {
      await expect(service.optimizeRemoteUrl('http://example.com/cover.jpg')).rejects.toThrow(
        'Remote cover URL must use HTTPS.'
      );
    });

    it('fetches HTTPS cover with no-referrer/omit credentials and optimizes it locally', async () => {
      const mockBlob = new Blob(['webp-bytes'], { type: 'image/webp' });
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => mockBlob,
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const optimizeSpy = vi
        .spyOn(service, 'optimize')
        .mockResolvedValue('data:image/webp;base64,localCover');

      const result = await service.optimizeRemoteUrl('https://covers.openlibrary.org/b/id/1-L.jpg');

      expect(result).toBe('data:image/webp;base64,localCover');
      expect(fetchMock).toHaveBeenCalledWith('https://covers.openlibrary.org/b/id/1-L.jpg', {
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: expect.any(AbortSignal),
      });
      expect(optimizeSpy).toHaveBeenCalledTimes(1);
    });

    it('returns empty string when fetch or optimization fails', async () => {
      globalThis.fetch = vi
        .fn()
        .mockRejectedValue(new TypeError('CORS blocked')) as unknown as typeof fetch;

      const remoteUrl = 'https://books.google.com/books/content?id=123';
      const result = await service.optimizeRemoteUrl(remoteUrl);

      expect(result).toBe('');
    });

    it('returns empty string when response is not ok', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }) as unknown as typeof fetch;

      const remoteUrl = 'https://covers.openlibrary.org/b/id/missing-L.jpg';
      const result = await service.optimizeRemoteUrl(remoteUrl);

      expect(result).toBe('');
    });

    it('rejects SVG or non-image blobs by returning empty string', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['<svg></svg>'], { type: 'image/svg+xml' }),
      }) as unknown as typeof fetch;

      const result = await service.optimizeRemoteUrl('https://covers.openlibrary.org/b/id/1-L.svg');
      expect(result).toBe('');
    });

    it('aborts and returns empty string when request exceeds timeout', async () => {
      vi.useFakeTimers();
      try {
        globalThis.fetch = vi.fn(
          (_input: RequestInfo | URL, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(new DOMException('Aborted', 'AbortError'));
              });
            })
        ) as unknown as typeof fetch;

        const promise = service.optimizeRemoteUrl(
          'https://covers.openlibrary.org/b/id/slow.jpg',
          50
        );
        await vi.advanceTimersByTimeAsync(60);

        await expect(promise).resolves.toBe('');
      } finally {
        vi.useRealTimers();
      }
    });

    it('rejects undersized placeholder images when minWidth or minHeight is specified', async () => {
      URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-pixel');
      URL.revokeObjectURL = vi.fn();

      class TinyMockImage {
        naturalWidth = 1;
        naturalHeight = 1;
        width = 1;
        height = 1;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;

        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      }

      globalThis.Image = TinyMockImage as unknown as typeof Image;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['pixel-bytes'], { type: 'image/png' }),
      }) as unknown as typeof fetch;

      const result = await service.optimizeRemoteUrl(
        'https://covers.openlibrary.org/b/id/1-S.jpg',
        { minWidth: 80, minHeight: 120 }
      );

      expect(result).toBe('');
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-pixel');
    });

    it('accepts remote images meeting minWidth and minHeight thresholds', async () => {
      URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-valid');
      URL.revokeObjectURL = vi.fn();

      class ValidMockImage {
        naturalWidth = 180;
        naturalHeight = 280;
        width = 180;
        height = 280;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;

        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      }

      globalThis.Image = ValidMockImage as unknown as typeof Image;

      const drawImage = vi.fn();
      const toDataURL = vi.fn().mockReturnValue('data:image/webp;base64,validCover');
      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: vi.fn().mockReturnValue({ drawImage }),
        toDataURL,
      } as unknown as HTMLCanvasElement;

      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        if (tagName === 'canvas') {
          return mockCanvas;
        }
        return document.createElement(tagName);
      });

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['valid-bytes'], { type: 'image/webp' }),
      }) as unknown as typeof fetch;

      const result = await service.optimizeRemoteUrl(
        'https://covers.openlibrary.org/b/id/123-L.jpg',
        { minWidth: 80, minHeight: 120 }
      );

      expect(result).toBe('data:image/webp;base64,validCover');
      expect(drawImage).toHaveBeenCalledTimes(1);
    });

    it('issues zero outbound fetches when offlineMode is enabled', async () => {
      const prefs = TestBed.inject(AppPreferencesService);
      prefs.setPreference('offlineMode', true);
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const result = await service.optimizeRemoteUrl(
        'https://covers.openlibrary.org/b/id/123-L.jpg'
      );

      expect(result).toBe('');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('rejects oversized responses via Content-Length header or blob.size', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-length': String(15 * 1024 * 1024) }),
        blob: async () => new Blob(['tiny'], { type: 'image/webp' }),
      }) as unknown as typeof fetch;

      const tooLargeByHeader = await service.optimizeRemoteUrl(
        'https://covers.openlibrary.org/b/id/123-L.jpg'
      );
      expect(tooLargeByHeader).toBe('');

      const oversizedBlob = new Blob(['x'], { type: 'image/webp' });
      Object.defineProperty(oversizedBlob, 'size', { value: 12 * 1024 * 1024 });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers(),
        blob: async () => oversizedBlob,
      }) as unknown as typeof fetch;

      const tooLargeByBlob = await service.optimizeRemoteUrl(
        'https://covers.openlibrary.org/b/id/123-L.jpg'
      );
      expect(tooLargeByBlob).toBe('');
    });

    it('distinguishes fetch_failed (CORS) from undersized placeholders in optimizeRemoteUrlDetailed', async () => {
      globalThis.fetch = vi
        .fn()
        .mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch;
      const corsResult = await service.optimizeRemoteUrlDetailed(
        'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg'
      );
      expect(corsResult).toEqual({ ok: false, reason: 'fetch_failed' });

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['tiny'], { type: 'image/png' }),
      }) as unknown as typeof fetch;
      vi.spyOn(service, 'optimize').mockResolvedValue('');

      const undersizedResult = await service.optimizeRemoteUrlDetailed(
        'https://covers.openlibrary.org/b/id/blank-L.jpg',
        { minWidth: 80, minHeight: 120 }
      );
      expect(undersizedResult).toEqual({ ok: false, reason: 'undersized' });

      const invalidUrlResult = await service.optimizeRemoteUrlDetailed('http://example.com/a.jpg');
      expect(invalidUrlResult).toEqual({ ok: false, reason: 'invalid_url' });
    });
  });
});
