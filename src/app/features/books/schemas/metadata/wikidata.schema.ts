import '@core/zod-config';
import * as z from 'zod';
import { BookMetadataCandidate } from '../../models/book-metadata.model';
import {
  MAX_API_ITEMS,
  boundedString,
  stripHtmlTags,
  parsePositiveInt,
  sanitizeExternalCoverUrl,
  extractPublicationYear,
  pickBestNormalizedIsbn,
} from './metadata-common.schema';

// ==========================================
// Wikidata SPARQL API (query.wikidata.org/sparql)
// ==========================================

const WikidataBindingValueSchema = z
  .object({
    value: boundedString,
  })
  .passthrough();

const WikidataSparqlResponseSchema = z
  .object({
    results: z
      .object({
        bindings: z
          .array(
            z
              .record(boundedString, WikidataBindingValueSchema)
              .refine((record) => Object.keys(record).length <= 32, {
                message: 'Too many SPARQL binding columns',
              })
          )
          .max(MAX_API_ITEMS),
      })
      .passthrough(),
  })
  .passthrough();

function formatWikimediaCoverUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) {
    return undefined;
  }

  let url = rawUrl.trim();
  if (!url) {
    return undefined;
  }

  if (url.startsWith('http://')) {
    url = `https://${url.slice(7)}`;
  }

  if (url.includes('commons.wikimedia.org/wiki/Special:FilePath/') && !url.includes('width=')) {
    url = `${url}${url.includes('?') ? '&' : '?'}width=400`;
  }

  return sanitizeExternalCoverUrl(url);
}

/**
 * Validates and maps a Wikidata SPARQL JSON payload (`results.bindings`) into `BookMetadataCandidate[]`.
 */
export function parseWikidataSparqlResponse(payload: unknown): BookMetadataCandidate[] {
  const parsed = WikidataSparqlResponseSchema.safeParse(payload);
  if (!parsed.success) {
    return [];
  }

  const candidates: BookMetadataCandidate[] = [];

  for (let index = 0; index < parsed.data.results.bindings.length; index++) {
    const binding = parsed.data.results.bindings[index];
    const rawTitle = binding['itemLabel']?.value;
    if (!rawTitle) {
      continue;
    }

    const title = stripHtmlTags(rawTitle);
    if (!title) {
      continue;
    }

    const rawItem = binding['item']?.value ?? '';
    const qidMatch = rawItem.match(/\/entity\/(Q\d+)$/i);
    const entityId = qidMatch ? qidMatch[1] : rawItem || String(index);

    const author = binding['authorLabel']?.value ? stripHtmlTags(binding['authorLabel'].value) : '';
    const isbn = pickBestNormalizedIsbn([binding['isbn13']?.value, binding['isbn10']?.value]);
    const totalPages = parsePositiveInt(binding['pages']?.value);
    const publicationYear = extractPublicationYear(binding['pubDate']?.value);
    const publisher = binding['publisherLabel']?.value
      ? stripHtmlTags(binding['publisherLabel'].value)
      : undefined;
    const seriesName = binding['seriesLabel']?.value
      ? stripHtmlTags(binding['seriesLabel'].value)
      : undefined;
    const seriesOrder = parsePositiveInt(binding['seriesOrdinal']?.value);
    const coverUrl = formatWikimediaCoverUrl(binding['image']?.value);

    candidates.push({
      id: `wikidata:${entityId}`,
      title,
      author,
      isbn,
      publisher: publisher || undefined,
      publicationYear,
      totalPages,
      coverUrl,
      ...(seriesName ? { seriesName } : {}),
      ...(seriesOrder !== undefined ? { seriesOrder } : {}),
      source: 'wikidata',
    });
  }

  return candidates;
}
