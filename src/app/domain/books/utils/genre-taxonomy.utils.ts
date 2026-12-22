import { getLocaleCollator } from '@core/utils/date-formatter';
import type { Book } from '../models/book.model';
import {
  GENRE_STEM_RULES,
  ROOT_GENRE_DEFINITIONS,
  ROOT_GENRE_IDS,
  ROOT_GENRE_TOKEN_PREFIX,
  type RootGenreDefinition,
  type RootGenreId,
} from './genre-taxonomy.data';
import { normalizeGenreKey, normalizeGenreTag } from './tag-normalization.utils';

export { ROOT_GENRE_IDS, ROOT_GENRE_TOKEN_PREFIX, type RootGenreId };

export interface ResolvedGenreEntry {
  readonly rootId: RootGenreId | null;
  readonly rootLabel: string;
  readonly rawTag: string;
  readonly normalizedRawKey: string;
}

export interface ResolvedGenreTaxonomy extends ResolvedGenreEntry {
  readonly subgenreLabel: string | null;
}

export interface RootGenreSubgenre {
  readonly tag: string;
  readonly key: string;
  readonly count: number;
}

export interface RootGenreGroup {
  readonly rootId: RootGenreId | null;
  readonly token: string;
  readonly label: string;
  readonly bookCount: number;
  readonly subgenres: readonly RootGenreSubgenre[];
}

const COMPOUND_SEPARATOR_RE = /\s*(?:\/|--|\||:|&)\s*/;
const ROOT_ID_SET = new Set<string>(ROOT_GENRE_IDS);
const ROOT_DEF_MAP = new Map<RootGenreId, RootGenreDefinition>();
const ALIAS_TO_ROOT = new Map<string, RootGenreId>();
const ROOT_LABEL_TO_ID = new Map<string, RootGenreId>();

for (const def of ROOT_GENRE_DEFINITIONS) {
  ROOT_DEF_MAP.set(def.id, def);
  ALIAS_TO_ROOT.set(normalizeGenreKey(def.id), def.id);
  ALIAS_TO_ROOT.set(normalizeGenreKey(def.es), def.id);
  ALIAS_TO_ROOT.set(normalizeGenreKey(def.en), def.id);
  ROOT_LABEL_TO_ID.set(normalizeGenreKey(def.es), def.id);
  ROOT_LABEL_TO_ID.set(normalizeGenreKey(def.en), def.id);
  for (const alias of def.aliases) {
    ALIAS_TO_ROOT.set(normalizeGenreKey(alias), def.id);
  }
}

function matchExactOrStem(normalizedSegment: string): RootGenreId | null {
  if (!normalizedSegment) return null;
  const exact = ALIAS_TO_ROOT.get(normalizedSegment);
  if (exact) return exact;

  for (const rule of GENRE_STEM_RULES) {
    if (rule.pattern.test(normalizedSegment)) {
      return rule.rootId;
    }
  }

  return null;
}

function splitCompoundSegments(rawTag: string): string[] {
  if (!COMPOUND_SEPARATOR_RE.test(rawTag)) return [];
  return rawTag
    .split(COMPOUND_SEPARATOR_RE)
    .map((part) => normalizeGenreTag(part))
    .filter((part) => part.length > 0);
}

/**
 * Checks whether a filter token targets a canonical Root Genre (`root:<id>`).
 */
export function isRootGenreToken(token: string): boolean {
  return parseRootGenreToken(token) !== null;
}

/**
 * Extracts a valid `RootGenreId` from a `root:<id>` token, or `null` otherwise.
 */
export function parseRootGenreToken(token: string): RootGenreId | null {
  const trimmed = token.trim().toLowerCase();
  if (!trimmed.startsWith(ROOT_GENRE_TOKEN_PREFIX)) return null;
  const candidate = trimmed.slice(ROOT_GENRE_TOKEN_PREFIX.length);
  return ROOT_ID_SET.has(candidate) ? (candidate as RootGenreId) : null;
}

/**
 * Formats a canonical Root Genre ID as a filter token (`root:<id>`).
 */
export function toRootGenreToken(rootId: RootGenreId): string {
  return `${ROOT_GENRE_TOKEN_PREFIX}${rootId}`;
}

/**
 * Returns the localized display label for a canonical Root Genre ID.
 */
export function resolveRootGenreLabel(rootId: RootGenreId, locale: 'es' | 'en' = 'es'): string {
  const def = ROOT_DEF_MAP.get(rootId);
  if (!def) return rootId;
  return locale === 'en' ? def.en : def.es;
}

/**
 * Returns the provider search query string (Open Library / Google Books) for a Root Genre ID.
 */
export function resolveRootGenreProviderQuery(rootId: RootGenreId): string {
  return ROOT_DEF_MAP.get(rootId)?.providerQuery ?? rootId;
}

/**
 * Resolves a raw genre tag into a canonical `RootGenreId` using the 3-tier engine:
 * 1. Exact multilingual alias dictionary
 * 2. Compound separator parser (`/`, `--`, `&`, `|`, `:`) from most-specific to generic
 * 3. Keyword/stem rule matcher
 */
export function resolveRootGenreId(rawTag: string): RootGenreId | null {
  const cleaned = normalizeGenreTag(rawTag);
  const normalized = normalizeGenreKey(cleaned);
  if (!normalized) return null;

  // Tier 1: exact alias match
  const exact = ALIAS_TO_ROOT.get(normalized);
  if (exact) return exact;

  // Tier 2: compound hierarchical path (prefer most-specific non-generic match)
  const segments = splitCompoundSegments(cleaned);
  if (segments.length > 1) {
    let genericFallback: RootGenreId | null = null;
    for (let i = segments.length - 1; i >= 0; i--) {
      const segNorm = normalizeGenreKey(segments[i]);
      const match = matchExactOrStem(segNorm);
      if (!match) continue;
      if (match !== 'contemporary-fiction' && match !== 'nonfiction') {
        return match;
      }
      if (!genericFallback) {
        genericFallback = match;
      }
    }
    if (genericFallback) return genericFallback;
  }

  // Tier 3: stem matcher on full normalized tag
  return matchExactOrStem(normalized);
}

/**
 * Resolves a raw genre tag into its canonical root genre plus extracted subgenre label.
 */
export function resolveGenreTaxonomy(
  rawTag: string,
  locale: 'es' | 'en' = 'es'
): ResolvedGenreTaxonomy {
  const cleaned = normalizeGenreTag(rawTag);
  const normalizedRawKey = normalizeGenreKey(cleaned);
  if (!cleaned || !normalizedRawKey) {
    return {
      rootId: null,
      rootLabel: '',
      rawTag: '',
      normalizedRawKey: '',
      subgenreLabel: null,
    };
  }

  const rootId = resolveRootGenreId(cleaned);
  const rootLabel = rootId ? resolveRootGenreLabel(rootId, locale) : cleaned;

  let subgenreLabel: string | null = null;
  const segments = splitCompoundSegments(cleaned);
  if (segments.length > 1) {
    const tail = segments[segments.length - 1];
    if (normalizeGenreKey(tail) !== normalizeGenreKey(rootLabel)) {
      subgenreLabel = tail;
    }
  } else if (rootId && normalizedRawKey !== normalizeGenreKey(rootLabel)) {
    subgenreLabel = cleaned;
  }

  return {
    rootId,
    rootLabel,
    rawTag: cleaned,
    normalizedRawKey,
    subgenreLabel,
  };
}

/**
 * Resolves a raw genre tag to the minimal entry shape used by `/books`, `/stats`, and `/explore`.
 */
export function resolveGenreEntry(rawTag: string, locale: 'es' | 'en' = 'es'): ResolvedGenreEntry {
  const {
    rootId,
    rootLabel,
    rawTag: cleaned,
    normalizedRawKey,
  } = resolveGenreTaxonomy(rawTag, locale);
  return { rootId, rootLabel, rawTag: cleaned, normalizedRawKey };
}

/**
 * Builds a deduplicated Root Genre → Subgenre tree from a list of books.
 * Each book is counted at most once per Root Genre group and per raw subgenre tag.
 */
export function buildRootGenreTree(
  books: readonly Pick<Book, 'genre'>[],
  locale: 'es' | 'en' = 'es'
): RootGenreGroup[] {
  const groups = new Map<
    string,
    {
      rootId: RootGenreId | null;
      token: string;
      label: string;
      bookCount: number;
      subgenres: Map<string, { tag: string; key: string; count: number }>;
    }
  >();

  for (const book of books) {
    if (!book.genre || book.genre.length === 0) continue;
    const seenGroupsInBook = new Set<string>();
    const seenSubInBook = new Set<string>();

    for (const rawTag of book.genre) {
      const entry = resolveGenreEntry(rawTag, locale);
      if (!entry.normalizedRawKey) continue;

      const groupKey = entry.rootId
        ? toRootGenreToken(entry.rootId)
        : `raw:${entry.normalizedRawKey}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = {
          rootId: entry.rootId,
          token: entry.rootId ? toRootGenreToken(entry.rootId) : entry.rawTag,
          label: entry.rootLabel,
          bookCount: 0,
          subgenres: new Map(),
        };
        groups.set(groupKey, group);
      }

      if (!seenGroupsInBook.has(groupKey)) {
        seenGroupsInBook.add(groupKey);
        group.bookCount += 1;
      }

      const subCompositeKey = `${groupKey}::${entry.normalizedRawKey}`;
      if (!seenSubInBook.has(subCompositeKey)) {
        seenSubInBook.add(subCompositeKey);
        const existingSub = group.subgenres.get(entry.normalizedRawKey);
        if (existingSub) {
          existingSub.count += 1;
        } else {
          group.subgenres.set(entry.normalizedRawKey, {
            tag: entry.rawTag,
            key: entry.normalizedRawKey,
            count: 1,
          });
        }
      }
    }
  }

  const collator = getLocaleCollator(locale === 'en' ? 'en-US' : 'es-ES', {
    sensitivity: 'base',
  });

  return Array.from(groups.values())
    .map((group) => ({
      rootId: group.rootId,
      token: group.token,
      label: group.label,
      bookCount: group.bookCount,
      subgenres: Array.from(group.subgenres.values()).sort(
        (a, b) => b.count - a.count || collator.compare(a.tag, b.tag)
      ),
    }))
    .sort((a, b) => b.bookCount - a.bookCount || collator.compare(a.label, b.label));
}

/**
 * Maps a filter token to either its canonical `root:<id>` index key (if it is an explicit
 * root token or exact localized root label) or its normalized raw tag key.
 */
export function resolveGenreFilterIndexKey(token: string): string {
  const explicitRoot = parseRootGenreToken(token);
  if (explicitRoot) return toRootGenreToken(explicitRoot);
  const key = normalizeGenreKey(token);
  if (!key) return '';
  const rootByLabel = ROOT_LABEL_TO_ID.get(key);
  if (rootByLabel) return toRootGenreToken(rootByLabel);
  return key;
}

/**
 * Checks whether a book's raw genre array matches a selected filter token.
 * Supports canonical `root:<id>` tokens, exact localized root labels, and raw subgenre tags.
 */
export function matchesGenreToken(
  bookGenres: readonly string[] | undefined,
  selectedToken: string
): boolean {
  if (!bookGenres || bookGenres.length === 0) return false;
  const filterKey = resolveGenreFilterIndexKey(selectedToken);
  if (!filterKey) return false;
  const rootId = parseRootGenreToken(filterKey);
  if (rootId) {
    return bookGenres.some((tag) => resolveRootGenreId(tag) === rootId);
  }
  return bookGenres.some((tag) => normalizeGenreKey(tag) === filterKey);
}
