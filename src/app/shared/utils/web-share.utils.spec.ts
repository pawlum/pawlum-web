import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canCopyImageToClipboard,
  canShareFiles,
  canShareFileType,
  canUseWebShare,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  downloadBlobFile,
  shareBlobFile,
} from './web-share.utils';

describe('web-share.utils', () => {
  const originalShare = navigator.share;
  const originalCanShare = navigator.canShare;
  const originalClipboard = navigator.clipboard;
  const originalClipboardItem = (globalThis as { ClipboardItem?: unknown }).ClipboardItem;

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: originalCanShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'ClipboardItem', {
      value: originalClipboardItem,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('detects Web Share support and shares a Blob file successfully', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: canShareMock,
      configurable: true,
      writable: true,
    });

    expect(canUseWebShare()).toBe(true);
    expect(canShareFiles()).toBe(true);

    const blob = new Blob(['png-bytes'], { type: 'image/png' });
    const status = await shareBlobFile(blob, 'card.png', 'Reading Card', 'Summary');

    expect(status).toBe('shared');
    expect(shareMock).toHaveBeenCalledTimes(1);
    const arg = shareMock.mock.calls[0][0] as ShareData;
    expect(arg.title).toBe('Reading Card');
    expect(arg.text).toBe('Summary');
    expect(arg.files?.[0]?.name).toBe('card.png');
  });

  it('returns cancelled when user dismisses share sheet (AbortError)', async () => {
    const abortError = new DOMException('Cancelled', 'AbortError');
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(abortError),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
      writable: true,
    });

    const status = await shareBlobFile(new Blob(['png'], { type: 'image/png' }), 'c.png', 'T');
    expect(status).toBe('cancelled');
  });

  it('returns unsupported when navigator.share or canShare is unavailable', async () => {
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(canUseWebShare()).toBe(false);
    expect(canShareFiles()).toBe(false);

    const status = await shareBlobFile(new Blob(['png'], { type: 'image/png' }), 'c.png', 'T');
    expect(status).toBe('unsupported');
  });

  it('probes Web Share support per MIME type via canShareFileType', () => {
    const canShareMock = vi.fn((data?: ShareData) => {
      const mime = data?.files?.[0]?.type;
      return mime === 'image/png';
    });

    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockResolvedValue(undefined),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: canShareMock,
      configurable: true,
      writable: true,
    });

    expect(canShareFileType('image/png', 'card.png')).toBe(true);
    expect(canShareFileType('application/json', 'snapshot.json')).toBe(false);
    expect(canShareFileType('application/epub+zip', 'book.epub')).toBe(false);
  });

  it('returns unsupported when navigator.share throws NotAllowedError', async () => {
    const notAllowedError = new DOMException('Not allowed', 'NotAllowedError');
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(notAllowedError),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
      writable: true,
    });

    const status = await shareBlobFile(
      new Blob(['{}'], { type: 'application/json' }),
      'snapshot.json',
      'Snapshot'
    );
    expect(status).toBe('unsupported');
  });

  it('returns failed when navigator.share throws a non-abort error', async () => {
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(new Error('Share failed')),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
      writable: true,
    });

    const status = await shareBlobFile(new Blob(['png'], { type: 'image/png' }), 'c.png', 'T');
    expect(status).toBe('failed');
  });

  it('copies image blob when ClipboardItem and clipboard.write are supported', async () => {
    const writeMock = vi.fn().mockResolvedValue(undefined);
    class MockClipboardItem {
      constructor(public readonly data: Record<string, Blob>) {}
    }

    Object.defineProperty(globalThis, 'ClipboardItem', {
      value: MockClipboardItem,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: { write: writeMock, writeText: vi.fn() },
      configurable: true,
      writable: true,
    });

    expect(canCopyImageToClipboard()).toBe(true);
    const ok = await copyImageBlobToClipboard(new Blob(['img'], { type: 'image/png' }));
    expect(ok).toBe(true);
    expect(writeMock).toHaveBeenCalledTimes(1);
  });

  it('returns false gracefully when ClipboardItem is missing', async () => {
    Object.defineProperty(globalThis, 'ClipboardItem', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(canCopyImageToClipboard()).toBe(false);
    expect(await copyImageBlobToClipboard(new Blob(['img'], { type: 'image/png' }))).toBe(false);
  });

  it('copies plain text via clipboard.writeText', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    expect(await copyTextToClipboard('hello')).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('hello');
  });

  it('downloads a blob and revokes the object URL', async () => {
    const clickMock = vi.fn();
    const anchor = { href: '', download: '', click: clickMock, parentNode: null };
    const docMock = {
      createElement: vi.fn().mockReturnValue(anchor),
      body: { appendChild: vi.fn() },
    } as unknown as Document;

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    vi.useFakeTimers();
    try {
      expect(downloadBlobFile(new Blob(['ok']), 'test.png', docMock)).toBe(true);
      expect(anchor.download).toBe('test.png');
      expect(clickMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1000);
      expect(revokeSpy).toHaveBeenCalledWith('blob:test-url');
    } finally {
      vi.useRealTimers();
    }
  });
});
