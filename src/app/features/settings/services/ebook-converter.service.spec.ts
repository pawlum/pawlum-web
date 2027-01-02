import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import {
  EbookConversionError,
  EbookConversionProgress,
  EbookConversionResult,
  MAX_CONVERTER_INPUT_BYTES,
} from '../models/ebook-converter.model';
import { EbookConverterService } from './ebook-converter.service';
import { createZipArchive } from '../utils/zip-archive.utils';

describe('EbookConverterService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  function setup(): EbookConverterService {
    TestBed.configureTestingModule({ providers: [EbookConverterService] });
    return TestBed.inject(EbookConverterService);
  }

  it('exposes supported conversion targets and excludes pdf -> epub', () => {
    const service = setup();
    expect(service.getSupportedTargets('pdf')).toEqual([]);
    expect(service.isConversionSupported('pdf', 'epub')).toBe(false);
    expect(service.isConversionSupported('cbz', 'pdf')).toBe(true);
    expect(service.isConversionSupported('txt', 'epub')).toBe(true);
  });

  it('rejects unsupported pairs with UNSUPPORTED_PAIR', async () => {
    const service = setup();
    const pdfFile = new File(['%PDF-1.4'], 'fixed.pdf', { type: 'application/pdf' });

    await expect(service.convert(pdfFile, { targetFormat: 'epub' })).rejects.toMatchObject({
      name: 'EbookConversionError',
      code: 'UNSUPPORTED_PAIR',
    });

    const cbzFile = new File(['pk'], 'comic.cbz', { type: 'application/vnd.comicbook+zip' });
    await expect(service.convert(cbzFile, { targetFormat: 'epub' })).rejects.toMatchObject({
      name: 'EbookConversionError',
      code: 'UNSUPPORTED_PAIR',
    });
  });

  it('rejects files larger than 100 MB with FILE_TOO_LARGE', async () => {
    const service = setup();
    const fakeLargeFile = {
      name: 'huge.txt',
      type: 'text/plain',
      size: MAX_CONVERTER_INPUT_BYTES + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;

    await expect(service.convert(fakeLargeFile, { targetFormat: 'epub' })).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });
  });

  it('rejects already aborted signals with CANCELLED', async () => {
    const service = setup();
    const controller = new AbortController();
    controller.abort();
    const txtFile = new File(['Hello world'], 'book.txt', { type: 'text/plain' });

    await expect(
      service.convert(txtFile, { targetFormat: 'md' }, { signal: controller.signal })
    ).rejects.toMatchObject({
      code: 'CANCELLED',
    });
  });

  it('converts TXT to EPUB via main-thread fallback and reports progress stages', async () => {
    vi.stubGlobal('Worker', undefined);
    const service = setup();
    const txtFile = new File(['Chapter 1\n\nOnce upon a time.'], 'story.txt', {
      type: 'text/plain',
    });
    const stages: string[] = [];

    const result = await service.convert(
      txtFile,
      { targetFormat: 'epub' },
      {
        onProgress: (p: EbookConversionProgress) => {
          stages.push(p.stage);
        },
      }
    );

    expect(result.fileName).toBe('story.epub');
    expect(result.mimeType).toBe('application/epub+zip');
    expect(result.targetFormat).toBe('epub');
    expect(result.sizeBytes).toBeGreaterThan(100);
    expect(stages).toContain('reading');
    expect(stages).toContain('parsing');
    expect(stages).toContain('generating');
    expect(stages).toContain('finalizing');
  });

  it('converts TXT to FB2, RTF, and MOBI via main-thread fallback', async () => {
    vi.stubGlobal('Worker', undefined);
    const service = setup();
    const txtFile = new File(['Capítulo 1\n\nTexto con eñe y acentos: áéíóú.'], 'historia.txt', {
      type: 'text/plain',
    });

    const fb2 = await service.convert(txtFile, { targetFormat: 'fb2' });
    expect(fb2.fileName).toBe('historia.fb2');
    expect(fb2.mimeType).toBe('application/x-fictionbook+xml');
    expect(await fb2.blob.text()).toContain('<FictionBook');

    const rtf = await service.convert(txtFile, { targetFormat: 'rtf' });
    expect(rtf.fileName).toBe('historia.rtf');
    expect(rtf.mimeType).toBe('application/rtf');
    expect(await rtf.blob.text()).toContain('{\\rtf1');

    const mobi = await service.convert(txtFile, { targetFormat: 'mobi' });
    expect(mobi.fileName).toBe('historia.mobi');
    expect(mobi.mimeType).toBe('application/x-mobipocket-ebook');
    const mobiBytes = new Uint8Array(await mobi.blob.arrayBuffer());
    expect(new TextDecoder('ascii').decode(mobiBytes.subarray(60, 68))).toBe('BOOKMOBI');
  });

  it('rejects DRM-protected EPUB files with DRM_PROTECTED', async () => {
    vi.stubGlobal('Worker', undefined);
    const service = setup();
    const drmZip = createZipArchive([
      { path: 'mimetype', data: 'application/epub+zip' },
      { path: 'META-INF/rights.xml', data: '<adept:rights>locked</adept:rights>' },
    ]);
    const epubFile = new File([drmZip as BlobPart], 'locked.epub', {
      type: 'application/epub+zip',
    });

    await expect(service.convert(epubFile, { targetFormat: 'html' })).rejects.toMatchObject({
      name: 'EbookConversionError',
      code: 'DRM_PROTECTED',
    });
  });

  it('rejects DRM-protected MOBI files with DRM_PROTECTED', async () => {
    vi.stubGlobal('Worker', undefined);
    const service = setup();
    const mobi = new Uint8Array(128);
    const view = new DataView(mobi.buffer);
    view.setUint16(76, 1, false);
    view.setUint32(78, 84, false);
    view.setUint16(84 + 12, 1, false);
    const file = new File([mobi as BlobPart], 'locked.mobi', {
      type: 'application/x-mobipocket-ebook',
    });

    await expect(service.convert(file, { targetFormat: 'epub' })).rejects.toMatchObject({
      code: 'DRM_PROTECTED',
    });
  });

  it('dispatches conversion to Web Worker and handles cancel signals', async () => {
    const posted: unknown[] = [];
    class MockWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      onmessageerror: (() => void) | null = null;
      postMessage(msg: unknown): void {
        posted.push(msg);
      }
      terminate(): void {
        // noop
      }
    }
    vi.stubGlobal('Worker', MockWorker);

    const service = setup();
    const controller = new AbortController();
    const txtFile = new File(['Hello worker'], 'worker.txt', { type: 'text/plain' });

    const promise = service.convert(txtFile, { targetFormat: 'md' }, { signal: controller.signal });

    // Wait one microtask so arrayBuffer() completes and postMessage is invoked
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(posted.length).toBe(1);
    expect((posted[0] as { action: string }).action).toBe('convert');

    controller.abort();
    await expect(promise).rejects.toThrowError(EbookConversionError);
    expect(posted.length).toBe(2);
    expect((posted[1] as { action: string }).action).toBe('cancel');
  });

  describe('startBackgroundConversion', () => {
    function createBook(overrides: Partial<Book> = {}): Book {
      return {
        id: 'book-bg-1',
        title: 'Foundation',
        author: 'Isaac Asimov',
        status: 'reading',
        totalPages: 320,
        currentPage: 80,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
        ebook: {
          format: 'epub',
          fileName: 'foundation.epub',
          sizeBytes: 2048,
          uploadedAt: '2026-01-01T00:00:00.000Z',
          progressFraction: 0.25,
          lastCfi: 'epubcfi(/6/4!/2)',
        },
        ...overrides,
      };
    }

    it('registers book-linked conversion with Download and Replace actions and replaces preserving pages', async () => {
      const saveFileMock = vi.fn().mockResolvedValue(undefined);
      const getFileMock = vi.fn().mockResolvedValue({
        bookId: 'book-bg-1',
        fileName: 'foundation.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: 2048,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
      });
      const latestBook = createBook({ currentPage: 95 });
      const updateBookMock = vi.fn().mockResolvedValue(undefined);
      const getByIdMock = vi.fn().mockResolvedValue(latestBook);
      const confirmMock = vi.fn().mockResolvedValue(true);
      const toastMock = vi.fn();

      TestBed.configureTestingModule({
        providers: [
          EbookConverterService,
          {
            provide: EbookStorageService,
            useValue: { getFile: getFileMock, saveFile: saveFileMock },
          },
          { provide: BooksService, useValue: { update: updateBookMock, getById: getByIdMock } },
          { provide: ConfirmDialogService, useValue: { confirm: confirmMock } },
          { provide: UiStateService, useValue: { showToast: toastMock } },
        ],
      });

      const service = TestBed.inject(EbookConverterService);
      const bgTasks = TestBed.inject(BackgroundTaskService);
      const converted: EbookConversionResult = {
        blob: new Blob(['pdf bytes'], { type: 'application/pdf' }),
        fileName: 'foundation.pdf',
        mimeType: 'application/pdf',
        targetFormat: 'pdf',
        sizeBytes: 4096,
        durationMs: 250,
      };
      vi.spyOn(service, 'convert').mockImplementation(async (_file, _opts, callbacks) => {
        callbacks?.onProgress?.({ stage: 'generating', percent: 60 });
        return converted;
      });

      const onDispose = vi.fn();
      const handle = service.startBackgroundConversion({
        book: createBook(),
        options: { targetFormat: 'pdf' },
        onDispose,
      });

      await handle.promise;
      const task = bgTasks.tasks().find((t) => t.id === handle.taskId);
      expect(task?.status).toBe('completed');
      expect(task?.actions?.map((a) => a.id)).toEqual(['download', 'replace']);

      await bgTasks.runAction(handle.taskId, 'replace');
      expect(confirmMock).toHaveBeenCalledOnce();
      expect(saveFileMock).toHaveBeenCalledOnce();
      expect(updateBookMock).toHaveBeenCalledOnce();
      const updated = updateBookMock.mock.calls[0][1] as Book;
      expect(updated.totalPages).toBe(320);
      expect(updated.currentPage).toBe(95);
      expect(updated.ebook?.format).toBe('pdf');
      expect(updated.ebook?.lastCfi).toBeUndefined();
      expect(bgTasks.tasks().find((t) => t.id === handle.taskId)).toBeUndefined();
      expect(onDispose).toHaveBeenCalledOnce();
    });

    it('excludes Replace action for book-linked RTF outputs', async () => {
      const getFileMock = vi.fn().mockResolvedValue({
        bookId: 'book-bg-1',
        fileName: 'foundation.epub',
        mimeType: 'application/epub+zip',
        format: 'epub',
        sizeBytes: 2048,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        blob: new Blob(['fake epub'], { type: 'application/epub+zip' }),
      });

      TestBed.configureTestingModule({
        providers: [
          EbookConverterService,
          { provide: EbookStorageService, useValue: { getFile: getFileMock, saveFile: vi.fn() } },
          { provide: BooksService, useValue: { update: vi.fn(), getById: vi.fn() } },
        ],
      });

      const service = TestBed.inject(EbookConverterService);
      const bgTasks = TestBed.inject(BackgroundTaskService);
      vi.spyOn(service, 'convert').mockResolvedValue({
        blob: new Blob(['{\\rtf1}'], { type: 'application/rtf' }),
        fileName: 'foundation.rtf',
        mimeType: 'application/rtf',
        targetFormat: 'rtf',
        sizeBytes: 128,
        durationMs: 40,
      });

      const handle = service.startBackgroundConversion({
        book: createBook(),
        options: { targetFormat: 'rtf' },
      });
      await handle.promise;

      const task = bgTasks.tasks().find((t) => t.id === handle.taskId);
      expect(task?.status).toBe('completed');
      expect(task?.actions?.map((a) => a.id)).toEqual(['download']);
    });

    it('cancels background conversion cleanly and disposes cached result/URLs on dismiss', async () => {
      const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      TestBed.configureTestingModule({
        providers: [
          EbookConverterService,
          { provide: UiStateService, useValue: { showToast: vi.fn() } },
        ],
      });

      const service = TestBed.inject(EbookConverterService);
      const bgTasks = TestBed.inject(BackgroundTaskService);
      const file = new File(['Hello'], 'notes.txt', { type: 'text/plain' });

      vi.spyOn(service, 'convert').mockResolvedValueOnce({
        blob: new Blob(['# Hello'], { type: 'text/markdown' }),
        fileName: 'notes.md',
        mimeType: 'text/markdown',
        targetFormat: 'md',
        sizeBytes: 64,
        durationMs: 25,
      });

      const onDispose = vi.fn();
      const doneHandle = service.startBackgroundConversion({
        file,
        options: { targetFormat: 'md' },
        onDispose,
      });
      await doneHandle.promise;

      const doneTask = bgTasks.tasks().find((t) => t.id === doneHandle.taskId);
      expect(doneTask?.actions?.map((a) => a.id)).toEqual(['download']);

      await bgTasks.runAction(doneHandle.taskId, 'download');
      expect(createUrlSpy).toHaveBeenCalledOnce();
      expect(clickSpy).toHaveBeenCalledOnce();

      bgTasks.dismissTask(doneHandle.taskId);
      expect(onDispose).toHaveBeenCalledOnce();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-url');

      // Cancelling an in-flight conversion aborts signal and transitions task to cancelled.
      let receivedSignal: AbortSignal | undefined;
      vi.spyOn(service, 'convert').mockImplementationOnce(
        (_f, _opts, callbacks) =>
          new Promise<EbookConversionResult>((_resolve, reject) => {
            receivedSignal = callbacks?.signal;
            callbacks?.signal?.addEventListener('abort', () => {
              reject(new EbookConversionError('CANCELLED', 'cancelled'));
            });
          })
      );

      const runningHandle = service.startBackgroundConversion({
        file,
        options: { targetFormat: 'html' },
      });
      await Promise.resolve();
      bgTasks.cancelTask(runningHandle.taskId);
      await expect(runningHandle.promise).rejects.toMatchObject({ code: 'CANCELLED' });
      expect(receivedSignal?.aborted).toBe(true);
      expect(bgTasks.tasks().find((t) => t.id === runningHandle.taskId)?.status).toBe('cancelled');
    });

    it('marks failed conversion as retryable and restarts when retryTask is invoked', async () => {
      TestBed.configureTestingModule({
        providers: [EbookConverterService],
      });

      const service = TestBed.inject(EbookConverterService);
      const bgTasks = TestBed.inject(BackgroundTaskService);
      const file = new File(['Hello'], 'retry.txt', { type: 'text/plain' });

      const convertSpy = vi
        .spyOn(service, 'convert')
        .mockRejectedValueOnce(new EbookConversionError('CONVERSION_FAILED', 'boom'))
        .mockResolvedValueOnce({
          blob: new Blob(['ok'], { type: 'text/markdown' }),
          fileName: 'retry.md',
          mimeType: 'text/markdown',
          targetFormat: 'md',
          sizeBytes: 2,
          durationMs: 10,
        });

      const first = service.startBackgroundConversion({
        file,
        options: { targetFormat: 'md' },
      });
      await expect(first.promise).rejects.toMatchObject({ code: 'CONVERSION_FAILED' });

      const failedTask = bgTasks.tasks().find((t) => t.id === first.taskId);
      expect(failedTask?.status).toBe('failed');
      expect(failedTask?.hasRetry).toBe(true);

      bgTasks.retryTask(first.taskId);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(convertSpy).toHaveBeenCalledTimes(2);
      expect(bgTasks.tasks()[0]?.status).toBe('completed');
    });
  });
});
