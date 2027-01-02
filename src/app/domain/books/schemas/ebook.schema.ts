import '../../../core/zod-config';
import * as z from 'zod';

export const EbookFormatSchema = z.enum([
  'epub',
  'mobi',
  'azw3',
  'kf8',
  'azw',
  'fb2',
  'cbz',
  'pdf',
  'txt',
  'md',
  'html',
]);

export const EbookBookmarkSchema = z.object({
  id: z.string().min(1).max(128),
  cfi: z.string().min(1).max(1_000),
  label: z.string().min(1).max(300),
  createdAt: z.string().min(1).max(64),
  progressFraction: z.number().min(0).max(1).optional(),
});

export const EbookPageAnchorSchema = z.object({
  fraction: z.number().min(0).max(1),
  physicalPage: z.number().int().min(0).max(100_000),
  updatedAt: z.string().min(1).max(64),
});

export const EbookSummarySchema = z.object({
  format: EbookFormatSchema,
  fileName: z.string().min(1).max(500),
  sizeBytes: z.number().int().min(0).max(1_073_741_824),
  uploadedAt: z.string().min(1).max(64),
  estimatedPages: z.number().int().min(1).max(100_000).optional(),
  lastCfi: z.string().min(1).max(1_000).optional(),
  progressFraction: z.number().min(0).max(1).optional(),
  syncedFromPhysicalAt: z.string().min(1).max(64).optional(),
  bookmarks: z.array(EbookBookmarkSchema).max(500).optional(),
  pageAnchors: z.array(EbookPageAnchorSchema).max(20).optional(),
});
