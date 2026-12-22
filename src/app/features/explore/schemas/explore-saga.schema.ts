import * as z from 'zod';
import type { ExploreSagaItem } from '../models/explore-saga.model';

const MAX_VOLUMES_PER_SAGA = 100;
const MAX_COVER_URLS = 4;
const MAX_AUTHORS = 20;
const MAX_GENRES = 20;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_SYNOPSIS_LENGTH = 2000;
const MAX_TEXT_LENGTH = 300;
const MAX_URL_LENGTH = 1024;
const MAX_SAGA_LIST_ITEMS = 60;

export const ExploreSagaSourceSchema = z.enum(['wikidata', 'openlibrary', 'hybrid']);

export const ExploreSagaPublicationStatusSchema = z.enum([
  'ongoing',
  'completed',
  'hiatus',
  'cancelled',
]);

export const ExploreSagaReasonSchema = z.object({
  kind: z.enum(['author', 'genre', 'curated']),
  seed: z.string().min(1).max(MAX_TEXT_LENGTH),
});

export const ExploreSagaVolumeSchema = z.object({
  id: z.string().min(1).max(MAX_TEXT_LENGTH),
  title: z.string().min(1).max(MAX_TEXT_LENGTH),
  author: z.string().max(MAX_TEXT_LENGTH),
  volumeNumber: z.number().int().min(1).max(500).optional(),
  publicationYear: z.number().int().min(1).max(3000).optional(),
  isbn: z.string().min(1).max(32).optional(),
  coverUrl: z.string().min(1).max(MAX_URL_LENGTH).optional(),
  totalPages: z.number().int().min(0).max(50000).optional(),
  synopsis: z.string().max(MAX_SYNOPSIS_LENGTH).optional(),
  genres: z.array(z.string().min(1).max(120)).max(MAX_GENRES).optional(),
  language: z.string().min(1).max(16).optional(),
  workKey: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
});

export const ExploreSagaItemSchema = z.object({
  id: z.string().min(1).max(MAX_TEXT_LENGTH),
  title: z.string().min(1).max(MAX_TEXT_LENGTH),
  normalizedKey: z.string().min(1).max(MAX_TEXT_LENGTH),
  authors: z.array(z.string().min(1).max(MAX_TEXT_LENGTH)).max(MAX_AUTHORS),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  expectedVolumes: z.number().int().min(1).max(500).optional(),
  publicationStatus: ExploreSagaPublicationStatusSchema.optional(),
  genres: z.array(z.string().min(1).max(120)).max(MAX_GENRES),
  coverUrls: z.array(z.string().min(1).max(MAX_URL_LENGTH)).max(MAX_COVER_URLS),
  volumes: z.array(ExploreSagaVolumeSchema).max(MAX_VOLUMES_PER_SAGA),
  source: ExploreSagaSourceSchema,
  reason: ExploreSagaReasonSchema.optional(),
  externalUrl: z.string().min(1).max(MAX_URL_LENGTH).optional(),
  fetchedAt: z.number().finite().min(0),
});

export const ExploreSagaListSchema = z.array(ExploreSagaItemSchema).max(MAX_SAGA_LIST_ITEMS);

export function isValidExploreSagaItemArray(value: unknown): value is ExploreSagaItem[] {
  return ExploreSagaListSchema.safeParse(value).success;
}
