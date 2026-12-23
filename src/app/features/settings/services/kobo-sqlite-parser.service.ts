import { DestroyRef, Injectable, inject } from '@angular/core';
import {
  EreaderImportedBook,
  EreaderImportError,
  KoboSqliteWorkerRequest,
  KoboSqliteWorkerResponse,
} from '../models/ereader-import.model';
import {
  assertValidKoboSqliteBytes,
  extractKoboBooksFromDatabase,
} from '../utils/kobo-sqlite-mapper.utils';

const LOCAL_SQL_WASM_RELATIVE_PATH = 'assets/wasm/sql-wasm.wasm';

/**
 * Resolves the local `sql-wasm.wasm` binary URL against `document.baseURI` for subpath deployments.
 */
export function resolveKoboSqlWasmUrl(baseUri?: string): string {
  const resolvedBase = baseUri ?? (typeof document !== 'undefined' ? document.baseURI : '');
  if (resolvedBase) {
    try {
      return new URL(LOCAL_SQL_WASM_RELATIVE_PATH, resolvedBase).toString();
    } catch {
      // Fall back to root-relative path if baseURI is malformed
    }
  }
  return `/${LOCAL_SQL_WASM_RELATIVE_PATH}`;
}

/**
 * Orchestrates lazy-loaded `sql.js` parsing of local `KoboReader.sqlite` files inside a
 * dedicated Web Worker with transparent main-thread fallback, magic-header checks, and
 * clean `Worker.terminate()` teardown.
 */
@Injectable({ providedIn: 'root' })
export class KoboSqliteParserService {
  private readonly destroyRef = inject(DestroyRef);
  private activeWorker: Worker | null = null;
  private nextRequestId = 1;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.terminateActiveWorker();
    });
  }

  /**
   * Parses a user-selected `KoboReader.sqlite` `File` into normalized `EreaderImportedBook[]`.
   */
  async parseFile(file: File): Promise<EreaderImportedBook[]> {
    const buffer = await file.arrayBuffer();
    return this.parseBytes(new Uint8Array(buffer), file.name);
  }

  /**
   * Parses raw `KoboReader.sqlite` bytes after verifying size and SQLite magic header.
   */
  async parseBytes(bytes: Uint8Array, fileName: string): Promise<EreaderImportedBook[]> {
    assertValidKoboSqliteBytes(bytes);

    if (typeof Worker !== 'undefined') {
      try {
        return await this.parseInWorker(bytes, fileName);
      } catch (err) {
        if (err instanceof EreaderImportError) {
          throw err;
        }
        // Fall through to main-thread fallback only if worker instantiation/transport failed
        return this.parseOnMainThread(bytes, fileName);
      }
    }

    return this.parseOnMainThread(bytes, fileName);
  }

  /**
   * Immediately terminates any active Kobo SQLite worker.
   */
  terminateActiveWorker(): void {
    if (this.activeWorker) {
      this.activeWorker.terminate();
      this.activeWorker = null;
    }
  }

  private parseInWorker(bytes: Uint8Array, fileName: string): Promise<EreaderImportedBook[]> {
    this.terminateActiveWorker();

    const worker = new Worker(new URL('../workers/kobo-sqlite.worker', import.meta.url), {
      type: 'module',
    });
    this.activeWorker = worker;
    const requestId = this.nextRequestId++;
    const wasmUrl = resolveKoboSqlWasmUrl();
    const copy = bytes.slice();

    return new Promise<EreaderImportedBook[]>((resolve, reject) => {
      const cleanup = (): void => {
        if (this.activeWorker === worker) {
          this.activeWorker = null;
        }
        worker.terminate();
      };

      worker.onmessage = (event: MessageEvent<KoboSqliteWorkerResponse>) => {
        const message = event.data;
        if (message.id !== requestId) return;
        cleanup();
        if (message.ok) {
          resolve(message.books);
        } else {
          const { code, message: text } = message.error;
          reject(
            code ? new EreaderImportError(code, text) : new EreaderImportError('worker-error', text)
          );
        }
      };

      worker.onerror = (event: ErrorEvent) => {
        cleanup();
        reject(new Error(event.message || 'Kobo SQLite worker failed unexpectedly.'));
      };

      worker.onmessageerror = () => {
        cleanup();
        reject(new Error('Kobo SQLite worker failed to deserialize response.'));
      };

      const request: KoboSqliteWorkerRequest = {
        id: requestId,
        fileName,
        wasmUrl,
        bytes: copy,
      };
      worker.postMessage(request, [copy.buffer]);
    });
  }

  private async parseOnMainThread(
    bytes: Uint8Array,
    fileName: string
  ): Promise<EreaderImportedBook[]> {
    const sqlJsModule = await import('sql.js');
    const initSqlJs = sqlJsModule.default;
    const wasmUrl = resolveKoboSqlWasmUrl();
    const SQL = await initSqlJs({
      locateFile: () => wasmUrl,
    });
    const db = new SQL.Database(bytes);
    try {
      return extractKoboBooksFromDatabase(db, fileName);
    } finally {
      db.close();
    }
  }
}
