import type * as z from 'zod';
import type { BookMetadataCandidate } from '../../models/book-metadata.model';
import {
  stripHtmlTags,
  sanitizeSynopsisText,
  normalizeLanguageCode,
  parsePositiveInt,
  sanitizeExternalCoverUrl,
  extractPublicationYear,
  pickBestNormalizedIsbn,
} from './metadata-common.schema';
import type {
  OpenLibraryBookDataSchema,
  OpenLibrarySearchDocSchema,
  OpenLibraryWorkEditionSchema,
} from './open-library.schema';

export function extractOpenLibraryDescription(
  raw?: string | { value?: string }
): string | undefined {
  if (!raw) {
    return undefined;
  }
  const text = typeof raw === 'string' ? raw : raw.value;
  return sanitizeSynopsisText(text);
}

function extractOpenLibraryLanguage(languages?: readonly { key?: string }[]): string | undefined {
  if (!languages) {
    return undefined;
  }
  for (const lang of languages) {
    const normalized = normalizeLanguageCode(lang.key);
    if (normalized) {
      return normalized;
    }
  }
  return undefined;
}

export function mapOpenLibraryBookData(
  entry: z.infer<typeof OpenLibraryBookDataSchema>,
  cleanedRequested: string,
  normalizedRequested: string | null
): BookMetadataCandidate | null {
  if (!entry?.title) {
    return null;
  }

  const title = stripHtmlTags(entry.title);
  if (!title) {
    return null;
  }

  const author = (entry.authors ?? [])
    .map((a) => (a.name ? stripHtmlTags(a.name) : ''))
    .filter(Boolean)
    .join(', ');

  const publisherRaw = entry.publishers?.find((p) => p.name)?.name;
  const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

  const isbn =
    pickBestNormalizedIsbn([
      ...(entry.identifiers?.isbn_13 ?? []),
      ...(entry.identifiers?.isbn_10 ?? []),
      normalizedRequested ?? undefined,
    ]) ??
    (cleanedRequested || undefined);

  const totalPages =
    typeof entry.number_of_pages === 'number' && entry.number_of_pages > 0
      ? Math.round(entry.number_of_pages)
      : undefined;

  const coverUrl = sanitizeExternalCoverUrl(
    entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small
  );
  const synopsis = extractOpenLibraryDescription(entry.description);
  const language = extractOpenLibraryLanguage(entry.languages);

  return {
    id: `openlibrary:${isbn ?? cleanedRequested}`,
    title,
    author,
    isbn,
    publisher: publisher || undefined,
    publicationYear: extractPublicationYear(entry.publish_date),
    totalPages,
    coverUrl,
    ...(synopsis ? { synopsis } : {}),
    ...(language ? { language } : {}),
    source: 'openlibrary',
  };
}

export function mapOpenLibrarySearchDocs(
  docs: z.infer<typeof OpenLibrarySearchDocSchema>[]
): BookMetadataCandidate[] {
  const candidates: BookMetadataCandidate[] = [];

  for (let index = 0; index < docs.length; index++) {
    const doc = docs[index];
    if (!doc.title) {
      continue;
    }

    const title = stripHtmlTags(doc.title);
    if (!title) {
      continue;
    }

    const author = (doc.author_name ?? [])
      .map((name) => stripHtmlTags(name))
      .filter(Boolean)
      .join(', ');

    const isbn = pickBestNormalizedIsbn(doc.isbn ?? []);
    const publisherRaw = doc.publisher?.find((p) => p.trim().length > 0);
    const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

    const totalPages =
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? Math.round(doc.number_of_pages_median)
        : undefined;

    const coverUrl =
      typeof doc.cover_i === 'number' && doc.cover_i > 0
        ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`)
        : undefined;

    const workKey = doc.key?.startsWith('/works/') ? doc.key : undefined;
    const language = doc.language
      ?.map((code) => normalizeLanguageCode(code))
      .find((code): code is string => Boolean(code));

    candidates.push({
      id: `openlibrary:${doc.key ?? isbn ?? index}`,
      title,
      author,
      isbn,
      publisher: publisher || undefined,
      publicationYear: extractPublicationYear(doc.first_publish_year),
      totalPages,
      coverUrl,
      ...(workKey ? { workKey } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
    });
  }

  return candidates;
}

export function mapOpenLibraryEditions(
  entries: z.infer<typeof OpenLibraryWorkEditionSchema>[],
  fallbackWorkInfo?: { title?: string; author?: string }
): BookMetadataCandidate[] {
  const fallbackTitle = fallbackWorkInfo?.title ? stripHtmlTags(fallbackWorkInfo.title) : '';
  const fallbackAuthor = fallbackWorkInfo?.author ? stripHtmlTags(fallbackWorkInfo.author) : '';
  const candidates: BookMetadataCandidate[] = [];

  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    const title = (entry.title ? stripHtmlTags(entry.title) : '') || fallbackTitle;
    if (!title) {
      continue;
    }

    const isbn = pickBestNormalizedIsbn([...(entry.isbn_13 ?? []), ...(entry.isbn_10 ?? [])]);

    const publisherRaw = entry.publishers
      ?.map((pub) => (typeof pub === 'string' ? pub : (pub.name ?? '')))
      .find((name) => name.trim().length > 0);
    const publisher = publisherRaw ? stripHtmlTags(publisherRaw) : undefined;

    const totalPages = parsePositiveInt(entry.number_of_pages);
    const coverId = entry.covers?.find((id) => typeof id === 'number' && id > 0);
    const coverUrl = coverId
      ? sanitizeExternalCoverUrl(`https://covers.openlibrary.org/b/id/${coverId}-L.jpg`)
      : undefined;
    const synopsis = extractOpenLibraryDescription(entry.description);
    const language = extractOpenLibraryLanguage(entry.languages);

    candidates.push({
      id: `openlibrary:${entry.key ?? isbn ?? index}`,
      title,
      author: fallbackAuthor,
      isbn,
      publisher: publisher || undefined,
      publicationYear: extractPublicationYear(entry.publish_date),
      totalPages,
      coverUrl,
      ...(synopsis ? { synopsis } : {}),
      ...(language ? { language } : {}),
      source: 'openlibrary',
    });
  }

  return candidates;
}
