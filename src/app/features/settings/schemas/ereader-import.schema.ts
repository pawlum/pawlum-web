import * as z from 'zod';

export const EreaderSourceKindSchema = z.enum([
  'koreader-lua',
  'koreader-json',
  'kobo-sqlite',
  'kobo-highlights',
]);

export const EreaderAnnotationKindSchema = z.enum(['quote', 'note', 'bookmark']);

export const EreaderImportActionSchema = z.enum(['link', 'create', 'skip']);

export const EreaderImportedAnnotationSchema = z.object({
  type: EreaderAnnotationKindSchema,
  text: z.string().min(0).max(20_000),
  note: z.string().min(0).max(10_000).optional(),
  chapter: z.string().min(0).max(500).optional(),
  pageNumber: z.number().int().min(1).max(100_000).optional(),
  progressFraction: z.number().min(0).max(1).optional(),
  createdAt: z.string().min(0).max(100).optional(),
});

export const EreaderImportedBookSchema = z.object({
  sourceKind: EreaderSourceKindSchema,
  sourceFileName: z.string().min(1).max(500),
  title: z.string().min(1).max(500),
  author: z.string().min(0).max(500),
  isbn: z.string().min(10).max(20).optional(),
  totalPages: z.number().int().min(1).max(100_000).optional(),
  currentPage: z.number().int().min(0).max(100_000).optional(),
  percentFinished: z.number().min(0).max(1).optional(),
  readStatus: z.enum(['pending', 'reading', 'completed']).optional(),
  lastReadAt: z.string().min(0).max(100).optional(),
  annotations: z.array(EreaderImportedAnnotationSchema).max(10_000),
});

export const EreaderBookMatchCandidateSchema = z.object({
  bookId: z.string().min(1).max(200),
  title: z.string().min(1).max(500),
  author: z.string().min(0).max(500),
  reason: z.enum(['isbn', 'title-author']),
  score: z.number().min(0).max(1),
});

export const EreaderImportPreviewItemSchema = z.object({
  id: z.string().min(1).max(200),
  imported: EreaderImportedBookSchema,
  match: EreaderBookMatchCandidateSchema.nullable(),
  action: EreaderImportActionSchema,
  newAnnotations: z.array(EreaderImportedAnnotationSchema).max(10_000),
  duplicateAnnotationCount: z.number().int().min(0).max(10_000),
});

export const EreaderImportPreviewSchema = z.object({
  sourceKind: EreaderSourceKindSchema,
  fileName: z.string().min(1).max(500),
  items: z.array(EreaderImportPreviewItemSchema).max(5_000),
  totalAnnotations: z.number().int().min(0).max(100_000),
  totalDuplicates: z.number().int().min(0).max(100_000),
  matchedCount: z.number().int().min(0).max(5_000),
  unmatchedCount: z.number().int().min(0).max(5_000),
  warnings: z.array(z.string().min(0).max(500)).max(200),
});

export const EreaderImportCommitOptionsSchema = z.object({
  updateProgress: z.boolean(),
  nonRegressiveProgress: z.boolean(),
  importAnnotations: z.boolean(),
  createUnmatchedBooks: z.boolean(),
});
