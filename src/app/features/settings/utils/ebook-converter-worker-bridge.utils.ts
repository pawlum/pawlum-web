import {
  ConverterWorkerRequest,
  ConverterWorkerResponse,
  EbookConversionError,
  EbookConversionErrorCode,
  EbookConversionProgress,
} from '../models/ebook-converter.model';

const WORKER_IDLE_TIMEOUT_MS = 60_000;

interface PendingConversion {
  resolve: (result: { bytes: Uint8Array; mimeType: string }) => void;
  reject: (err: unknown) => void;
  onProgress?: (progress: EbookConversionProgress) => void;
}

export class EbookConverterWorkerBridge {
  private worker: Worker | null = null;
  private workerDisabled = false;
  nextRequestId = 1;
  private readonly pending = new Map<number, PendingConversion>();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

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

  getOrCreateWorker(): Worker | null {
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

  dispatchToWorker(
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
