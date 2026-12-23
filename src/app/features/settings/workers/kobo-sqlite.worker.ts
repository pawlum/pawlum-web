/// <reference lib="webworker" />

import {
  EreaderImportError,
  KoboSqliteWorkerErrorResponse,
  KoboSqliteWorkerRequest,
  KoboSqliteWorkerSuccessResponse,
} from '../models/ereader-import.model';
import {
  assertValidKoboSqliteBytes,
  extractKoboBooksFromDatabase,
} from '../utils/kobo-sqlite-mapper.utils';

function serializeError(id: number, err: unknown): KoboSqliteWorkerErrorResponse {
  if (err instanceof EreaderImportError) {
    return {
      id,
      ok: false,
      error: {
        name: err.name,
        message: err.message,
        code: err.code,
      },
    };
  }
  if (err instanceof Error) {
    return {
      id,
      ok: false,
      error: {
        name: err.name,
        message: err.message,
      },
    };
  }
  return {
    id,
    ok: false,
    error: {
      name: 'Error',
      message: String(err),
    },
  };
}

addEventListener('message', async ({ data }: MessageEvent<KoboSqliteWorkerRequest>) => {
  try {
    assertValidKoboSqliteBytes(data.bytes);

    const sqlJsModule = await import('sql.js');
    const initSqlJs = sqlJsModule.default;
    const SQL = await initSqlJs({
      locateFile: () => data.wasmUrl,
    });

    const db = new SQL.Database(data.bytes);
    try {
      const books = extractKoboBooksFromDatabase(db, data.fileName);
      const response: KoboSqliteWorkerSuccessResponse = {
        id: data.id,
        ok: true,
        books,
      };
      postMessage(response);
    } finally {
      db.close();
    }
  } catch (err) {
    postMessage(serializeError(data.id, err));
  }
});
