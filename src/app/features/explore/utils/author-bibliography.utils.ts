import type { ExploreBookItem, ExploreResolvedLanguage } from '../models/explore.model';

const ISO_639_2_TO_1: Readonly<Record<string, string>> = {
  spa: 'es',
  eng: 'en',
  fra: 'fr',
  fre: 'fr',
  deu: 'de',
  ger: 'de',
  ita: 'it',
  por: 'pt',
  jpn: 'ja',
  cat: 'ca',
  glg: 'gl',
  eus: 'eu',
  baq: 'eu',
  rus: 'ru',
  zho: 'zh',
  chi: 'zh',
  kor: 'ko',
  nld: 'nl',
  dut: 'nl',
  pol: 'pl',
  swe: 'sv',
  nor: 'no',
  dan: 'da',
  fin: 'fi',
  tur: 'tr',
  ara: 'ar',
  heb: 'he',
  ell: 'el',
  gre: 'el',
  ces: 'cs',
  cze: 'cs',
  hun: 'hu',
  ron: 'ro',
  rum: 'ro',
  ukr: 'uk',
  hin: 'hi',
};

export interface PartitionedAuthorBooks {
  readonly preferred: readonly ExploreBookItem[];
  readonly otherLanguages: readonly ExploreBookItem[];
}

/**
 * Normalizes ISO-639-1, ISO-639-2/3, and BCP-47 language tags to a lowercase 2-letter code.
 * Returns null if the input is empty or cannot be mapped reliably.
 */
export function normalizeBookLanguageCode(language?: string): string | null {
  if (!language) return null;
  const cleaned = language.trim().toLowerCase().replace('_', '-');
  if (!cleaned) return null;

  const primary = cleaned.split('-')[0];
  if (!primary) return null;

  if (primary.length === 2 && /^[a-z]{2}$/.test(primary)) {
    return primary;
  }

  return ISO_639_2_TO_1[primary] ?? null;
}

/**
 * Formats a book language tag into a compact uppercase badge (e.g. 'EN', 'ES', 'FR', 'JA').
 */
export function formatBookLanguageBadge(language?: string): string | null {
  const code = normalizeBookLanguageCode(language);
  return code ? code.toUpperCase() : null;
}

/**
 * Splits an author's bibliography into editions matching the user's preferred language
 * and original/other-language editions, preserving relevance order in each group.
 */
export function partitionAuthorBooksByLanguage(
  books: readonly ExploreBookItem[],
  preferredLanguage: ExploreResolvedLanguage
): PartitionedAuthorBooks {
  if (preferredLanguage === 'global') {
    return {
      preferred: [...books],
      otherLanguages: [],
    };
  }

  const preferred: ExploreBookItem[] = [];
  const otherLanguages: ExploreBookItem[] = [];

  for (const book of books) {
    const code = normalizeBookLanguageCode(book.language);
    if (code === preferredLanguage) {
      preferred.push(book);
    } else {
      otherLanguages.push(book);
    }
  }

  return { preferred, otherLanguages };
}
