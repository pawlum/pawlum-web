import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { EbookExtractorError, type EbookFormat } from '@domain/books/models/ebook.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { detectEbookFormat } from '@features/books/utils/ebook-metadata-merge.utils';
import {
  buildConvertedFileName,
  collectConverterTransferables,
  ConvertedDocument,
  ConverterWorkerRequest,
  ConverterWorkerResponse,
  ConvertibleTargetFormat,
  EbookConversionError,
  EbookConversionErrorCode,
  EbookConversionOptions,
  EbookConversionProgress,
  EbookConversionResult,
  getSupportedTargetFormats,
  isConversionSupported,
  TARGET_FORMAT_MIME_TYPES,
} from '../models/ebook-converter.model';
import { assertFileSizeWithinLimit } from '../utils/converter-parsers.utils';
import {
  EbookBackgroundConversionHandle,
  StartBackgroundConversionRequest,
  runBackgroundEbookConversion,
} from '../utils/ebook-converter-background.utils';
import { ES_EBOOK_CONVERTER_COPY, type EbookConverterCopy } from '../utils/ebook-converter.i18n';

export type { EbookBackgroundConversionHandle, StartBackgroundConversionRequest };

const WORKER_IDLE_TIMEOUT_MS = 60_000;

export interface EbookConversionCallbacks {
  onProgress?: (progress: EbookConversionProgress) => void;
  signal?: AbortSignal;
}

interface PendingConversion {
  resolve: (result: { bytes: Uint8Array; mimeType: string }) => void;
  reject: (err: unknown) => void;
  onProgress?: (progress: EbookConversionProgress) => void;
}

/**
 * Lazy, off-main-thread facade for local client-side eBook format conversion.
 * Automatically falls back to lazy main-thread dynamic imports when Web Workers are unavailable.
 */
@Injectable({ providedIn: 'root' })
export class EbookConverterService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly uiState = inject(UiStateService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly i18n = inject(I18nService);

  private worker: Worker | null = null;
  private workerDisabled = false;
  private nextRequestId = 1;
  private readonly pending = new Map<number, PendingConversion>();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.terminateWorker();
    });
  }

  getSupportedTargets(format: EbookFormat): readonly ConvertibleTargetFormat[] {
    return getSupportedTargetFormats(format);
  }

  isConversionSupported(from: EbookFormat, to: ConvertibleTargetFormat): boolean {
    return isConversionSupported(from, to);
  }

  startBackgroundConversion(
    request: StartBackgroundConversionRequest
  ): EbookBackgroundConversionHandle {
    return runBackgroundEbookConversion(request, {
      backgroundTasks: this.backgroundTasks,
      uiState: this.uiState,
      confirmDialog: this.confirmDialog,
      getEbookStorage: () => this.injector.get(EbookStorageService),
      getBooksService: () => this.injector.get(BooksService),
      resolveCopy: () => this.resolveCopy(),
      executeConvert: (file, options, callbacks) => this.convert(file, options, callbacks),
      restart: (nextRequest) => this.startBackgroundConversion(nextRequest),
    });
  }

  private async resolveCopy(): Promise<EbookConverterCopy> {
    if (this.i18n.locale() === 'en') {
      const mod = await import('../utils/ebook-converter.en.i18n');
      return mod.EN_EBOOK_CONVERTER_COPY;
    }
    return ES_EBOOK_CONVERTER_COPY;
  }

  async convert(
    file: File,
    options: EbookConversionOptions,
    callbacks: EbookConversionCallbacks = {}
  ): Promise<EbookConversionResult> {
    const startTime = performance.now();
    const { onProgress, signal } = callbacks;

    this.assertNotAborted(signal);
    assertFileSizeWithinLimit(file.size);

    let sourceFormat: EbookFormat;
    try {
      sourceFormat = detectEbookFormat(file);
    } catch (err: unknown) {
      if (err instanceof EbookExtractorError) {
        throw new EbookConversionError('UNSUPPORTED_PAIR', err.message);
      }
      throw new EbookConversionError('CONVERSION_FAILED', 'Unable to detect source eBook format.');
    }

    if (!this.isConversionSupported(sourceFormat, options.targetFormat)) {
      throw new EbookConversionError(
        'UNSUPPORTED_PAIR',
        `Converting from .${sourceFormat.toUpperCase()} to .${options.targetFormat.toUpperCase()} is not supported.`
      );
    }

    if (sourceFormat === 'pdf') {
      throw new EbookConversionError(
        'UNSUPPORTED_PAIR',
        'Converting from .PDF is not supported in the web client.'
      );
    }

    onProgress?.({ stage: 'reading', percent: 5 });
    const worker = this.getOrCreateWorker();
    let output: { bytes: Uint8Array; mimeType: string };

    if (sourceFormat === 'txt' || sourceFormat === 'md' || sourceFormat === 'cbz') {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      this.assertNotAborted(signal);
      if (worker) {
        const requestId = this.nextRequestId++;
        output = await this.dispatchToWorker(
          worker,
          {
            id: requestId,
            action: 'convert',
            sourceFormat,
            fileName: file.name,
            bytes: rawBytes,
            options,
          },
          collectConverterTransferables([rawBytes]),
          onProgress,
          signal
        );
      } else {
        output = await this.runFallbackConvertRaw(
          sourceFormat,
          rawBytes,
          file.name,
          options,
          onProgress,
          signal
        );
      }
    } else {
      onProgress?.({ stage: 'parsing', percent: 20 });
      const doc = await this.parseDomSource(file, sourceFormat);
      this.assertNotAborted(signal);
      if (worker) {
        const requestId = this.nextRequestId++;
        output = await this.dispatchToWorker(
          worker,
          { id: requestId, action: 'write', doc, options },
          this.collectDocumentTransferables(doc),
          onProgress,
          signal
        );
      } else {
        output = await this.runFallbackWrite(doc, options, onProgress, signal);
      }
    }

    this.assertNotAborted(signal);
    onProgress?.({ stage: 'finalizing', percent: 100 });

    const blob = new Blob([output.bytes as BlobPart], { type: output.mimeType });
    return {
      blob,
      fileName: buildConvertedFileName(file.name, options.targetFormat),
      mimeType: output.mimeType,
      targetFormat: options.targetFormat,
      sizeBytes: blob.size,
      durationMs: Math.max(0, Math.round(performance.now() - startTime)),
    };
  }

  terminateWorker(): void {
    this.clearIdleTimer();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.pending.size > 0) {
      const error = new EbookConversionError('CANCELLED', 'Converter worker was terminated.');
      for (const entry of this.pending.values()) {
        entry.reject(error);
      }
      this.pending.clear();
    }
  }

  private async parseDomSource(
    file: File,
    sourceFormat: Exclude<EbookFormat, 'txt' | 'md' | 'cbz' | 'pdf'>
  ): Promise<ConvertedDocument> {
    const domParsers = await import('../utils/converter-dom-parsers.utils');
    if (sourceFormat === 'html') {
      return domParsers.parseHtmlToDocument(await file.text(), file.name);
    }
    if (sourceFormat === 'fb2') {
      return domParsers.parseFb2ToDocument(new Uint8Array(await file.arrayBuffer()), file.name);
    }
    if (sourceFormat === 'epub') {
      return domParsers.parseEpubToDocument(new Uint8Array(await file.arrayBuffer()), file.name);
    }
    return domParsers.parseMobiLikeToDocument(file, sourceFormat);
  }

  private async runFallbackConvertRaw(
    sourceFormat: 'txt' | 'md' | 'cbz',
    bytes: Uint8Array,
    fileName: string,
    options: EbookConversionOptions,
    onProgress?: (progress: EbookConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<{ bytes: Uint8Array; mimeType: string }> {
    const { parseWorkerSafeSource } = await import('../utils/converter-parsers.utils');
    const doc = await parseWorkerSafeSource(sourceFormat, bytes, fileName, onProgress);
    this.assertNotAborted(signal);
    return this.runFallbackWrite(doc, options, onProgress, signal);
  }

  private async runFallbackWrite(
    doc: ConvertedDocument,
    options: EbookConversionOptions,
    onProgress?: (progress: EbookConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<{ bytes: Uint8Array; mimeType: string }> {
    this.assertNotAborted(signal);
    onProgress?.({ stage: 'generating', percent: 65 });

    let bytes: Uint8Array;
    if (options.targetFormat === 'pdf') {
      const { writePdfDocument } = await import('../utils/converter-pdf-writer.utils');
      bytes = await writePdfDocument(doc, options);
    } else if (options.targetFormat === 'fb2') {
      const { writeFb2Document } = await import('../utils/converter-fb2-rtf-writers.utils');
      bytes = writeFb2Document(doc, options);
    } else if (options.targetFormat === 'rtf') {
      const { writeRtfDocument } = await import('../utils/converter-fb2-rtf-writers.utils');
      bytes = writeRtfDocument(doc, options);
    } else if (options.targetFormat === 'mobi') {
      const { writeMobiDocument } = await import('../utils/converter-mobi-writer.utils');
      bytes = writeMobiDocument(doc, options);
    } else {
      const writers = await import('../utils/converter-writers.utils');
      switch (options.targetFormat) {
        case 'epub':
          bytes = writers.writeEpub3(doc, options);
          break;
        case 'html':
          bytes = writers.writeHtmlDocument(doc, options);
          break;
        case 'md':
          bytes = writers.writeMarkdownDocument(doc, options);
          break;
        case 'txt':
          bytes = writers.writePlainTextDocument(doc, options);
          break;
      }
    }

    this.assertNotAborted(signal);
    onProgress?.({ stage: 'finalizing', percent: 95 });
    return { bytes, mimeType: TARGET_FORMAT_MIME_TYPES[options.targetFormat] };
  }

  private collectDocumentTransferables(doc: ConvertedDocument): Transferable[] {
    const buffers: unknown[] = [];
    if (doc.cover) {
      buffers.push(doc.cover.bytes);
    }
    if (doc.comicPages) {
      for (const page of doc.comicPages) {
        buffers.push(page.bytes);
      }
    }
    return collectConverterTransferables(buffers);
  }

  private getOrCreateWorker(): Worker | null {
    if (this.worker) {
      return this.worker;
    }
    if (this.workerDisabled || typeof Worker === 'undefined') {
      return null;
    }

    try {
      const worker = new Worker(new URL('../workers/ebook-converter.worker', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<ConverterWorkerResponse>) => {
        this.handleWorkerMessage(event.data);
      };
      worker.onerror = (event: ErrorEvent) => {
        this.handleWorkerFailure(
          new EbookConversionError(
            'CONVERSION_FAILED',
            event.message || 'Converter worker encountered an unexpected error.'
          )
        );
      };
      worker.onmessageerror = () => {
        this.handleWorkerFailure(
          new EbookConversionError(
            'CONVERSION_FAILED',
            'Converter worker failed to deserialize data.'
          )
        );
      };
      this.worker = worker;
      return worker;
    } catch {
      this.workerDisabled = true;
      return null;
    }
  }

  private dispatchToWorker(
    worker: Worker,
    request: Exclude<ConverterWorkerRequest, { action: 'cancel' }>,
    transfer: Transferable[],
    onProgress?: (progress: EbookConversionProgress) => void,
    signal?: AbortSignal
  ): Promise<{ bytes: Uint8Array; mimeType: string }> {
    this.clearIdleTimer();

    return new Promise<{ bytes: Uint8Array; mimeType: string }>((resolve, reject) => {
      const cleanupAbort = (): void => {
        signal?.removeEventListener('abort', handleAbort);
      };

      const handleAbort = (): void => {
        this.pending.delete(request.id);
        cleanupAbort();
        try {
          worker.postMessage({ id: this.nextRequestId++, action: 'cancel', targetId: request.id });
        } catch {
          // Ignore postMessage failures during cancellation
        }
        this.scheduleIdleTermination();
        reject(new EbookConversionError('CANCELLED', 'Conversion was cancelled.'));
      };

      this.pending.set(request.id, {
        resolve: (value) => {
          cleanupAbort();
          resolve(value);
        },
        reject: (err) => {
          cleanupAbort();
          reject(err);
        },
        onProgress,
      });

      signal?.addEventListener('abort', handleAbort, { once: true });

      try {
        worker.postMessage(request, transfer);
      } catch (err: unknown) {
        this.pending.delete(request.id);
        cleanupAbort();
        this.scheduleIdleTermination();
        reject(err);
      }
    });
  }

  private handleWorkerMessage(message: ConverterWorkerResponse): void {
    const entry = this.pending.get(message.id);
    if (!entry) {
      return;
    }
    if (message.type === 'progress') {
      entry.onProgress?.(message.progress);
      return;
    }
    this.pending.delete(message.id);
    this.scheduleIdleTermination();
    if (message.type === 'success') {
      entry.resolve({ bytes: message.bytes, mimeType: message.mimeType });
    } else {
      const code: EbookConversionErrorCode = message.error.code ?? 'CONVERSION_FAILED';
      entry.reject(new EbookConversionError(code, message.error.message));
    }
  }

  private handleWorkerFailure(error: EbookConversionError): void {
    this.clearIdleTimer();
    const entries = Array.from(this.pending.values());
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const entry of entries) {
      entry.reject(error);
    }
  }

  private assertNotAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      throw new EbookConversionError('CANCELLED', 'Conversion was cancelled.');
    }
  }

  private scheduleIdleTermination(): void {
    if (this.pending.size > 0 || !this.worker) {
      return;
    }
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.pending.size === 0) {
        this.terminateWorker();
      }
    }, WORKER_IDLE_TIMEOUT_MS);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
