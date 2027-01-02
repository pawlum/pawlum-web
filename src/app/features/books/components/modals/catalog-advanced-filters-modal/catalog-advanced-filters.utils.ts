import { normalizeGenreKey } from '@domain/books/utils/tag-normalization.utils';
import {
  parseRootGenreToken,
  resolveRootGenreId,
  toRootGenreToken,
  RootGenreGroup,
  RootGenreSubgenre,
} from '@domain/books/utils/genre-taxonomy.utils';

export function toggleGenre(current: readonly string[], genre: string): string[] {
  const normalizedTarget = normalizeGenreKey(genre);
  const exists = current.some((g) => normalizeGenreKey(g) === normalizedTarget);
  const targetRootId = parseRootGenreToken(genre);

  if (targetRootId) {
    const rootToken = toRootGenreToken(targetRootId);
    const next = exists
      ? current.filter((g) => normalizeGenreKey(g) !== normalizeGenreKey(rootToken))
      : [
          ...current.filter((g) => {
            const gRoot = parseRootGenreToken(g) ?? resolveRootGenreId(g);
            return gRoot !== targetRootId;
          }),
          rootToken,
        ];
    return next;
  }

  const updated = exists
    ? current.filter((g) => normalizeGenreKey(g) !== normalizedTarget)
    : [...current, genre];
  return updated;
}

export function toggleSubgenre(
  current: readonly string[],
  group: RootGenreGroup,
  sub: RootGenreSubgenre
): string[] {
  const subKey = normalizeGenreKey(sub.tag);
  const rootTokenKey = group.rootId ? normalizeGenreKey(toRootGenreToken(group.rootId)) : '';
  const hasSub = current.some((g) => normalizeGenreKey(g) === subKey);

  if (hasSub) {
    const withoutSub = current.filter((g) => normalizeGenreKey(g) !== subKey);
    return withoutSub;
  }

  // Replace parent root token with the narrowed raw subgenre so filter precision tightens immediately.
  const withoutParentRoot = rootTokenKey
    ? current.filter((g) => normalizeGenreKey(g) !== rootTokenKey)
    : current;
  return [...withoutParentRoot, sub.tag];
}

export function activeSubgenreGroups(
  grouped: boolean,
  selectedGenres: readonly string[],
  groups: readonly RootGenreGroup[]
): RootGenreGroup[] {
  if (!grouped) return [];
  const selected = selectedGenres;
  if (selected.length === 0) return [];

  const activeRootIds = new Set<string>();
  for (const token of selected) {
    const rootId = parseRootGenreToken(token) ?? resolveRootGenreId(token);
    if (rootId) {
      activeRootIds.add(toRootGenreToken(rootId));
    }
  }
  if (activeRootIds.size === 0) return [];

  return groups.filter(
    (group) =>
      group.rootId !== null &&
      activeRootIds.has(toRootGenreToken(group.rootId)) &&
      group.subgenres.length > 1
  );
}

export function isSubgenreSelected(genres: readonly string[], sub: RootGenreSubgenre): boolean {
  const key = normalizeGenreKey(sub.tag);
  return genres.some((genre) => normalizeGenreKey(genre) === key);
}

export function genreDisplayList(
  grouped: boolean,
  groups: readonly RootGenreGroup[],
  tags: readonly { tag: string; count: number }[]
): Array<{ token: string; label: string; count: number }> {
  return grouped
    ? groups.map((group) => ({ token: group.token, label: group.label, count: group.bookCount }))
    : tags.map((item) => ({ token: item.tag, label: item.tag, count: item.count }));
}
