import type {
  ExploreBookItem,
  ExploreLanguageScope,
  ExploreResolvedLanguage,
} from '../models/explore.model';
import { normalizeBookLanguageCode } from './author-bibliography.utils';

export const OPEN_LIBRARY_SEARCH_FIELDS =
  'key,title,author_name,isbn,publisher,first_publish_year,number_of_pages_median,cover_i,language,subject,edition_count';

export interface ExploreFetchOptions {
  readonly language?: ExploreResolvedLanguage;
  readonly genre?: string;
  readonly limit?: number;
  readonly signal?: AbortSignal;
}

export function resolveExploreLanguage(
  scope: ExploreLanguageScope,
  appLocale: 'es' | 'en'
): ExploreResolvedLanguage {
  if (scope === 'app') {
    return appLocale;
  }
  return scope;
}

export function strictFilterByLanguage(
  items: readonly ExploreBookItem[],
  language: ExploreResolvedLanguage
): ExploreBookItem[] {
  if (language === 'global') {
    return [...items];
  }
  return items.filter((item) => normalizeBookLanguageCode(item.language) === language);
}

export function filterByLanguagePreference(
  items: readonly ExploreBookItem[],
  language: ExploreResolvedLanguage
): ExploreBookItem[] {
  if (language === 'global') {
    return [...items];
  }
  const matching: ExploreBookItem[] = [];
  const rest: ExploreBookItem[] = [];
  for (const item of items) {
    if (normalizeBookLanguageCode(item.language) === language) {
      matching.push(item);
    } else {
      rest.push(item);
    }
  }
  // Prefer matching language first without leaving author bibliographies sparse if tags are omitted.
  return [...matching, ...rest];
}

export function toOpenLibraryLangCode(language: ExploreResolvedLanguage): string | undefined {
  if (language === 'es') return 'spa';
  if (language === 'en') return 'eng';
  return undefined;
}
