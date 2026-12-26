import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EbookConversionError,
  EbookConversionProgress,
  MAX_CONVERTER_INPUT_BYTES,
} from '../models/ebook-converter.model';
import { EbookConverterService } from './ebook-converter.service';
import { createZipArchive } from '../utils/zip-archive.utils';

describe('EbookConverterService', () => {
  afterEach(() => {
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
});
