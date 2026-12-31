import type { ExploreAuthorSummary, ExploreAuthorWorksResult } from '../models/explore.model';
import type {
  fetchOpenLibraryAuthorProfile,
  fetchWikipediaAuthorSummary,
} from './author-profile-providers.utils';

export function mergeAuthorProfile(
  baseWorks: ExploreAuthorWorksResult | null,
  olProfile: Awaited<ReturnType<typeof fetchOpenLibraryAuthorProfile>>,
  wikiSummary: Awaited<ReturnType<typeof fetchWikipediaAuthorSummary>>,
  normalized: string,
  cleaned: string
): { author: ExploreAuthorSummary; books: ExploreAuthorWorksResult['books'] } {
  const books = baseWorks?.books ?? [];
  const mergedGenres = Array.from(
    new Set([...(baseWorks?.author.topGenres ?? []), ...(olProfile?.topSubjects ?? [])])
  ).slice(0, 6);

  const bio =
    (wikiSummary?.bio && wikiSummary.bio.length >= (olProfile?.bio?.length ?? 0)
      ? wikiSummary.bio
      : olProfile?.bio) ?? wikiSummary?.bio;

  const photoUrl = wikiSummary?.photoUrl ?? olProfile?.photoUrl;
  const birthYear = olProfile?.birthYear;
  const deathYear = olProfile?.deathYear;
  const country = wikiSummary?.country;

  const enrichedAuthor: ExploreAuthorSummary = {
    name: olProfile?.name ?? baseWorks?.author.name ?? cleaned,
    normalizedName: normalized,
    workCount: books.length,
    topGenres: mergedGenres,
    ...(baseWorks?.author.sampleCoverUrl
      ? { sampleCoverUrl: baseWorks.author.sampleCoverUrl }
      : {}),
    ...(photoUrl ? { photoUrl } : {}),
    ...(bio ? { bio } : {}),
    ...(birthYear !== undefined ? { birthYear } : {}),
    ...(deathYear !== undefined ? { deathYear } : {}),
    ...(country ? { country } : {}),
    ...(olProfile?.openLibraryAuthorKey
      ? { openLibraryAuthorKey: olProfile.openLibraryAuthorKey }
      : {}),
    ...(olProfile?.wikidataId ? { wikidataId: olProfile.wikidataId } : {}),
  };

  return { author: enrichedAuthor, books };
}
