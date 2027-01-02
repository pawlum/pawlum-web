import '../../../core/zod-config';
import * as z from 'zod';
import {
  AUDIOBOOK_MAX_DURATION_SECONDS,
  AUDIOBOOK_MAX_SIZE_BYTES,
  AUDIOBOOK_MAX_TRACKS,
  AudiobookFormatSchema,
} from '@domain/books/schemas/audiobook.schema';
import { EbookFormatSchema } from '@domain/books/schemas/ebook.schema';
import { ReadingGoalsSchema } from '@domain/books/schemas/reading-goals.schema';
import { BackupPreferencesSchema } from './backup-preferences.schema';

export const ENCRYPTED_BACKUP_MIN_ITERATIONS = 100_000;
export const ENCRYPTED_BACKUP_MAX_ITERATIONS = 2_000_000;

export const EncryptedBackupEnvelopeSchema = z.object({
  format: z.literal('bookstack-encrypted-backup'),
  version: z.union([z.literal(1), z.literal(2)]),
  payloadType: z.enum(['json', 'zip']),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z
    .number()
    .int()
    .min(ENCRYPTED_BACKUP_MIN_ITERATIONS)
    .max(ENCRYPTED_BACKUP_MAX_ITERATIONS),
  cipher: z.literal('AES-GCM-256'),
  salt: z.string().min(1).max(256),
  iv: z.string().min(1).max(256),
  ciphertext: z.string().min(1).max(140_000_000),
  exportedAt: z.string().min(1).max(64),
});

export function isEncryptedBackupPayload(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return false;
  }
  return (raw as Record<string, unknown>)['format'] === 'bookstack-encrypted-backup';
}

export const MAX_BACKUP_RECORDS = 25_000;

export const BackupEbookManifestEntrySchema = z.object({
  bookId: z.string().min(1).max(128),
  path: z.string().min(1).max(300),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(160),
  format: EbookFormatSchema,
  sizeBytes: z.number().int().nonnegative().max(1_073_741_824),
  uploadedAt: z.string().min(1).max(64),
});

export const BackupAudiobookManifestEntrySchema = z.object({
  bookId: z.string().min(1).max(128),
  trackId: z.string().min(1).max(256),
  trackIndex: z
    .number()
    .int()
    .min(0)
    .max(AUDIOBOOK_MAX_TRACKS - 1),
  path: z.string().min(1).max(400),
  title: z.string().min(1).max(500),
  fileName: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(128),
  format: AudiobookFormatSchema,
  durationSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  sizeBytes: z.number().int().nonnegative().max(AUDIOBOOK_MAX_SIZE_BYTES),
  uploadedAt: z.string().min(1).max(64),
});

export const BackupEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  app: z.literal('BookStack'),
  exportedAt: z.string().min(1).max(64),
  books: z.array(z.unknown()).max(MAX_BACKUP_RECORDS),
  readingLogs: z
    .array(z.unknown())
    .max(MAX_BACKUP_RECORDS * 5)
    .default([]),
  annotations: z.array(z.unknown()).max(100_000).optional(),
  seriesMetadata: z.array(z.unknown()).max(MAX_BACKUP_RECORDS).default([]),
  readingGoals: ReadingGoalsSchema.nullable().optional(),
  preferences: BackupPreferencesSchema.optional(),
  ebooks: z.array(BackupEbookManifestEntrySchema).max(MAX_BACKUP_RECORDS).optional(),
  audiobookMetadata: z.array(z.unknown()).max(MAX_BACKUP_RECORDS).optional(),
  audiobooks: z.array(BackupAudiobookManifestEntrySchema).max(100_000).optional(),
});
