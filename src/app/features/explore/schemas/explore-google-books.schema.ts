import '@core/zod-config';
import * as z from 'zod';
import {
  MAX_API_ARRAY,
  MAX_API_ITEMS,
  MAX_API_PAGES,
  boundedDescription,
  boundedString,
  extractPublicationYear,
  normalizeLanguageCode,
  pickBestNormalizedIsbn,
  sanitizeExternalCoverUrl,
  sanitizeSynopsisText,
  stripHtmlTags,
} from '../../books/schemas/metadata/metadata-common.schema';
import type { ExploreBookItem, ExploreProviderSource } from '../models/explore.model';
import {
  MAX_EXPLORE_FEED_ITEMS,
  MAX_EXPLORE_TITLE_LENGTH,
  MAX_EXPLORE_AUTHOR_LENGTH,
  MAX_EXPLORE_ID_LENGTH,
} from './explore-item.schema';
import {
  extractRawArray,
  boundGoogleBooksRawEntry,
  cleanAuthors,
  cleanGenres,
  buildExploreBookItem,
} from './explore-response-normalization.utils';

const GoogleBooksExploreItemSchema = z
  .object({
    id: boundedString.optional(),
    volumeInfo: z
      .object({
        title: boundedString.optional(),
        subtitle: boundedString.optional(),
        authors: z.array(boundedString).max(MAX_API_ARRAY).optional(),
        publisher: boundedString.optional(),
        publishedDate: boundedString.optional(),
        pageCount: z.number().optional(),
        description: boundedDescription.optional(),
        language: boundedString.optional(),
        categories: z.array(boundedString).max(MAX_API_ARRAY).optional(),
        industryIdentifiers: z
          .array(
            z
              .object({
                type: boundedString.optional(),
                identifier: boundedString.optional(),
              })
              .passthrough()
          )
          .max(MAX_API_ARRAY)
          .optional(),
        imageLinks: z
          .object({
            extraLarge: boundedString.optional(),
            large: boundedString.optional(),
            medium: boundedString.optional(),
            small: boundedString.optional(),
            thumbnail: boundedString.optional(),
            smallThumbnail: boundedString.optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough(),
  })
  .passthrough();

export function parseGoogleBooksExploreResponse(
  payload: unknown,
  limit = MAX_EXPLORE_FEED_ITEMS
): ExploreBookItem[] {
  const rawItems = extractRawArray(payload, 'items');
  if (!rawItems) {
    return [];
  }

  const maxItems = Math.min(Math.max(1, limit), MAX_EXPLORE_FEED_ITEMS);
  const scanLimit = Math.min(rawItems.length, MAX_API_ITEMS);
  const items: ExploreBookItem[] = [];

  for (let i = 0; i < scanLimit && items.length < maxItems; i++) {
    const parsedEntry = GoogleBooksExploreItemSchema.safeParse(
      boundGoogleBooksRawEntry(rawItems[i])
    );
    if (!parsedEntry.success) continue;

    const entry = parsedEntry.data;
    const info = entry.volumeInfo;
    if (!info.title) continue;

    const baseTitle = stripHtmlTags(info.title);
    if (!baseTitle) continue;
    const subtitle = info.subtitle ? stripHtmlTags(info.subtitle) : '';
    const fullTitle =
      subtitle && !baseTitle.toLowerCase().includes(subtitle.toLowerCase())
        ? `${baseTitle}: ${subtitle}`
        : baseTitle;
    const title = fullTitle.slice(0, MAX_EXPLORE_TITLE_LENGTH);

    const authors = cleanAuthors(info.authors);
    const author = authors.join(', ').slice(0, MAX_EXPLORE_AUTHOR_LENGTH);
    const identifiers = info.industryIdentifiers ?? [];
    const isbn = pickBestNormalizedIsbn([
      ...identifiers.filter((id) => id.type === 'ISBN_13').map((id) => id.identifier),
      ...identifiers.filter((id) => id.type === 'ISBN_10').map((id) => id.identifier),
      ...identifiers.map((id) => id.identifier),
    ]);
    const publisher = info.publisher ? stripHtmlTags(info.publisher).slice(0, 200) : undefined;
    const totalPages =
      typeof info.pageCount === 'number' && info.pageCount > 0
        ? Math.min(MAX_API_PAGES, Math.round(info.pageCount))
        : undefined;
    const genres = cleanGenres(info.categories);
    const coverUrl = sanitizeExternalCoverUrl(
      info.imageLinks?.extraLarge ??
        info.imageLinks?.large ??
        info.imageLinks?.medium ??
        info.imageLinks?.thumbnail ??
        info.imageLinks?.small ??
        info.imageLinks?.smallThumbnail
    );
    const synopsis = sanitizeSynopsisText(info.description);
    const language = normalizeLanguageCode(info.language);
    const source: ExploreProviderSource = 'googlebooks';
    const id = `googlebooks:${entry.id ?? isbn ?? i}`.slice(0, MAX_EXPLORE_ID_LENGTH);

    const validated = buildExploreBookItem({
      id,
      title,
      author,
      authors,
      ...(isbn ? { isbn } : {}),
      ...(publisher ? { publisher } : {}),
      publicationYear: extractPublicationYear(info.publishedDate),
      ...(totalPages ? { totalPages } : {}),
      ...(coverUrl ? { coverUrl } : {}),
      ...(synopsis ? { synopsis } : {}),
      ...(genres.length > 0 ? { genres } : {}),
      ...(language ? { language } : {}),
      source,
    });

    if (validated) {
      items.push(validated);
    }
  }

  return items;
}
