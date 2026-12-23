export type EreaderSourceKind =
  'koreader-lua' | 'koreader-json' | 'kobo-sqlite' | 'kobo-highlights';

export type EreaderAnnotationKind = 'quote' | 'note' | 'bookmark';

export type EreaderImportAction = 'link' | 'create' | 'skip';

export interface EreaderImportedAnnotation {
  type: EreaderAnnotationKind;
  text: string;
  note?: string;
  chapter?: string;
  pageNumber?: number;
  progressFraction?: number;
  createdAt?: string;
}

export interface EreaderImportedBook {
  sourceKind: EreaderSourceKind;
  sourceFileName: string;
  title: string;
  author: string;
  isbn?: string;
  totalPages?: number;
  currentPage?: number;
  percentFinished?: number;
  readStatus?: 'pending' | 'reading' | 'completed';
  lastReadAt?: string;
  annotations: EreaderImportedAnnotation[];
}

export interface EreaderBookMatchCandidate {
  bookId: string;
  title: string;
  author: string;
  reason: 'isbn' | 'title-author';
  score: number;
}

export interface EreaderImportPreviewItem {
  id: string;
  imported: EreaderImportedBook;
  match: EreaderBookMatchCandidate | null;
  action: EreaderImportAction;
  newAnnotations: EreaderImportedAnnotation[];
  duplicateAnnotationCount: number;
}

export interface EreaderImportPreview {
  sourceKind: EreaderSourceKind;
  fileName: string;
  items: EreaderImportPreviewItem[];
  totalAnnotations: number;
  totalDuplicates: number;
  matchedCount: number;
  unmatchedCount: number;
  warnings: string[];
}

export interface EreaderImportCommitOptions {
  updateProgress: boolean;
  nonRegressiveProgress: boolean;
  importAnnotations: boolean;
  createUnmatchedBooks: boolean;
}

export type EreaderImportErrorCode =
  | 'file-too-large'
  | 'invalid-sqlite-header'
  | 'malformed-input'
  | 'nesting-limit-exceeded'
  | 'unsupported-schema'
  | 'worker-error';

export class EreaderImportError extends Error {
  constructor(
    public readonly code: EreaderImportErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'EreaderImportError';
  }
}

export interface KoboSqliteWorkerRequest {
  id: number;
  fileName: string;
  wasmUrl: string;
  bytes: Uint8Array;
}

export interface KoboSqliteWorkerSuccessResponse {
  id: number;
  ok: true;
  books: EreaderImportedBook[];
}

export interface KoboSqliteWorkerErrorResponse {
  id: number;
  ok: false;
  error: {
    name: string;
    message: string;
    code?: EreaderImportErrorCode;
  };
}

export type KoboSqliteWorkerResponse =
  KoboSqliteWorkerSuccessResponse | KoboSqliteWorkerErrorResponse;
