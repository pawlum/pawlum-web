import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';

export interface ExploreGenrePill {
  readonly key: string;
  readonly label: string;
  readonly providerQuery: string;
}

interface CanonicalGenreEntry {
  readonly key: string;
  readonly es: string;
  readonly en: string;
  readonly aliases: readonly string[];
}

const CANONICAL_GENRES: readonly CanonicalGenreEntry[] = [
  {
    key: 'fantasy',
    es: 'Fantasía',
    en: 'Fantasy',
    aliases: ['fantasy', 'fantasia', 'epic fantasy', 'alta fantasia', 'urban fantasy'],
  },
  {
    key: 'science fiction',
    es: 'Ciencia ficción',
    en: 'Science Fiction',
    aliases: [
      'science fiction',
      'ciencia ficcion',
      'sci-fi',
      'scifi',
      'sci fi',
      'ficcion cientifica',
      'sf',
    ],
  },
  {
    key: 'mystery',
    es: 'Misterio',
    en: 'Mystery',
    aliases: ['mystery', 'misterio', 'detective', 'policiaca', 'novela negra', 'crime', 'crimen'],
  },
  {
    key: 'thriller',
    es: 'Thriller',
    en: 'Thriller',
    aliases: ['thriller', 'suspense', 'suspenso', 'psychological thriller'],
  },
  {
    key: 'horror',
    es: 'Terror',
    en: 'Horror',
    aliases: ['horror', 'terror', 'miedo'],
  },
  {
    key: 'romance',
    es: 'Romance',
    en: 'Romance',
    aliases: ['romance', 'romantica', 'novela romantica', 'love stories'],
  },
  {
    key: 'history',
    es: 'Historia',
    en: 'History',
    aliases: [
      'history',
      'historia',
      'historical',
      'historical fiction',
      'ficcion historica',
      'novela historica',
    ],
  },
  {
    key: 'classics',
    es: 'Clásicos',
    en: 'Classics',
    aliases: [
      'classics',
      'classic',
      'clasicos',
      'clasico',
      'classic literature',
      'literatura clasica',
    ],
  },
  {
    key: 'contemporary fiction',
    es: 'Ficción contemporánea',
    en: 'Contemporary Fiction',
    aliases: [
      'contemporary fiction',
      'contemporary',
      'ficcion contemporanea',
      'contemporanea',
      'literary fiction',
      'ficcion literaria',
    ],
  },
  {
    key: 'fiction',
    es: 'Ficción',
    en: 'Fiction',
    aliases: ['fiction', 'ficcion', 'novela', 'novel', 'novels'],
  },
  {
    key: 'nonfiction',
    es: 'No ficción',
    en: 'Nonfiction',
    aliases: ['nonfiction', 'non-fiction', 'non fiction', 'no ficcion', 'ensayo', 'essay'],
  },
  {
    key: 'biography',
    es: 'Biografía',
    en: 'Biography',
    aliases: ['biography', 'biografia', 'biographies', 'autobiography', 'autobiografia', 'memoir'],
  },
  {
    key: 'adventure',
    es: 'Aventura',
    en: 'Adventure',
    aliases: ['adventure', 'aventura', 'aventuras'],
  },
  {
    key: 'young adult',
    es: 'Juvenil',
    en: 'Young Adult',
    aliases: ['young adult', 'young-adult', 'ya', 'juvenil', 'literatura juvenil'],
  },
  {
    key: 'poetry',
    es: 'Poesía',
    en: 'Poetry',
    aliases: ['poetry', 'poesia', 'poem', 'poemas'],
  },
  {
    key: 'comics',
    es: 'Cómics',
    en: 'Comics',
    aliases: ['comics', 'comic', 'graphic novels', 'novela grafica', 'manga'],
  },
  {
    key: 'self-help',
    es: 'Autoayuda',
    en: 'Self-Help',
    aliases: ['self-help', 'self help', 'autoayuda', 'desarrollo personal', 'personal development'],
  },
  {
    key: 'philosophy',
    es: 'Filosofía',
    en: 'Philosophy',
    aliases: ['philosophy', 'filosofia'],
  },
  {
    key: 'psychology',
    es: 'Psicología',
    en: 'Psychology',
    aliases: ['psychology', 'psicologia'],
  },
  {
    key: 'science',
    es: 'Ciencia',
    en: 'Science',
    aliases: ['science', 'ciencia', 'popular science', 'divulgacion'],
  },
];

const ALIAS_TO_ENTRY = new Map<string, CanonicalGenreEntry>();
for (const entry of CANONICAL_GENRES) {
  ALIAS_TO_ENTRY.set(normalizeSearchText(entry.key), entry);
  ALIAS_TO_ENTRY.set(normalizeSearchText(entry.es), entry);
  ALIAS_TO_ENTRY.set(normalizeSearchText(entry.en), entry);
  for (const alias of entry.aliases) {
    ALIAS_TO_ENTRY.set(normalizeSearchText(alias), entry);
  }
}

export function normalizeExploreGenreKey(raw: string): string {
  const normalized = normalizeSearchText(raw).replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  return ALIAS_TO_ENTRY.get(normalized)?.key ?? normalized;
}

export function toExploreGenreProviderQuery(raw: string): string {
  const normalized = normalizeSearchText(raw).replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const entry = ALIAS_TO_ENTRY.get(normalized);
  return entry ? entry.key : raw.trim();
}

export function formatExploreGenreLabel(raw: string, locale: 'es' | 'en'): string {
  const normalized = normalizeSearchText(raw).replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const entry = ALIAS_TO_ENTRY.get(normalized);
  if (entry) {
    return locale === 'en' ? entry.en : entry.es;
  }
  return raw.trim();
}

function formatSubjectClause(rawGenre: string): string {
  const mapped = toExploreGenreProviderQuery(rawGenre).replace(/"/g, '').trim();
  if (!mapped) return '';
  return /\s/.test(mapped) ? `subject:"${mapped}"` : `subject:${mapped}`;
}

export function formatOpenLibrarySubjectQuery(rawGenre: string): string {
  return formatSubjectClause(rawGenre);
}

export function formatGoogleBooksSubjectQuery(rawGenre: string): string {
  return formatSubjectClause(rawGenre);
}

export function buildExploreGenrePills(
  profileGenres: readonly string[],
  defaultGenres: readonly string[],
  locale: 'es' | 'en',
  limit = 6
): ExploreGenrePill[] {
  const pills: ExploreGenrePill[] = [];
  const seenKeys = new Set<string>();

  for (const raw of [...profileGenres, ...defaultGenres]) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeExploreGenreKey(trimmed);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    pills.push({
      key,
      label: formatExploreGenreLabel(trimmed, locale),
      providerQuery: toExploreGenreProviderQuery(trimmed),
    });

    if (pills.length >= limit) break;
  }

  return pills;
}
