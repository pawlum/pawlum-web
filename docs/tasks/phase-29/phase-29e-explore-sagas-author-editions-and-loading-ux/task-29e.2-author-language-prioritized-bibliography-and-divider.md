# Task 29E.2: Language-Prioritized Author Bibliography & Original-Editions Divider

## Goal

Ensure opening any author in `AuthorDetailModal` prioritizes editions matching the user's selected language (`exploreLanguageScope` / app locale) at the top of the bibliography, and cleanly separates original-language and other-language editions into a clearly delimited bottom section with language badges.

## Target Files & Line Pointers

- `src/app/features/explore/utils/author-bibliography.utils.ts` (NEW — pure partitioning, language normalization, and badge formatting utilities)
- `src/app/features/explore/utils/author-bibliography.utils.spec.ts` (NEW — unit tests)
- `src/app/features/explore/utils/explore-providers.utils.ts` (L251–L344 — `fetchAuthorWorks` localized + general query fusion)
- `src/app/features/explore/utils/explore-fusion.utils.ts` (L54–L145 — prefer selected-language title/cover/synopsis/language tag during cross-edition fusion)
- `src/app/features/explore/services/author-profile.service.ts` (L79–L82, L209–L333 — key author cache by resolved explore language `es | en | global`)
- `src/app/features/explore/services/author-profile.service.spec.ts` (update/add language-scoped caching tests)
- `src/app/features/explore/components/explore-book-card/explore-book-card.ts` & `.html` (optional `showLanguageBadge` input displaying compact ISO badge e.g. `EN`, `FR`)
- `src/app/features/explore/components/author-detail-modal/author-detail-modal.ts` & `.html` (L124–L210 — render preferred-language section + delimited original/other-language bottom section with smart expand/collapse)
- `src/app/features/explore/components/author-detail-modal/author-detail-modal.spec.ts` (component tests for partitioned sections & divider)
- `src/app/core/i18n/domains/explore.i18n.ts` & `src/app/core/i18n/domains/explore.en.i18n.ts`

## Implementation Requirements

1. **Language-Aware Author Fetching & Fusion:**
   - In `AuthorProfileService.loadAuthorProfile()`, resolve the active explore language via `resolveExploreLanguage(options.scopeOverride ?? this.appPreferences.exploreLanguageScope(), locale)` and include it in the session cache key (`${normalized}:${locale}:${language}`) and IndexedDB `'author'` cache key (`${normalized}:${language}`).
   - In `fetchAuthorWorks()`, when `language !== 'global'` (`es` or `en`), run:
     - Localized Open Library search (`author:"..." language:spa` or `language:eng`) + general Open Library author search (to capture original works lacking translations), plus Google Books (`langRestrict=${language}`) and fallback if sparse.
     - Pass localized results FIRST into `deduplicateExploreBooks(..., language)` and enhance `mergeExploreBookItems()` so when `incoming` matches `preferredLanguage` and `existing` does not, the localized `title`, `coverUrl` (if available), `synopsis`, and `language` win cleanly!
2. **Deterministic Bibliography Partitioning (`author-bibliography.utils.ts`):**
   - `partitionAuthorBooksByLanguage(books: readonly ExploreBookItem[], preferredLanguage: ExploreResolvedLanguage)`:
     - If `preferredLanguage === 'global'`: `{ preferred: [...books], otherLanguages: [] }`.
     - Otherwise (`'es'` or `'en'`):
       - Normalize ISO-639-1 / ISO-639-2 codes (`spa`/`es-ES` → `'es'`, `eng`/`en-US` → `'en'`, `fra`/`fre` → `'fr'`, etc.).
       - `preferred`: books matching `preferredLanguage`.
       - `otherLanguages`: books in other languages or without a matching language tag, preserving relevance order.
   - `formatBookLanguageBadge(language?: string): string | null` returning compact uppercase 2-letter code (`EN`, `ES`, `FR`, `DE`, `JA`, etc.).
3. **Author Modal UI Separation (`author-detail-modal.html` & `.ts`):**
   - When `preferredBooks().length > 0`: render primary grid under a clear localized heading (e.g., _"Ediciones en español (12)"_ / _"Editions in English (12)"_, `data-testid="author-preferred-editions"`).
   - When `otherLanguageBooks().length > 0`: render a clearly delimited bottom `<section data-testid="author-original-editions">` with:
     - Visual top border/divider (`border-t border-subtle pt-5`) and a subtle editorial header banner: _"Ediciones en idioma original y otros idiomas ({count})"_ / _"Original & other language editions ({count})"_ + micro-subtitle explaining these are original-language or untranslated editions.
     - Smart collapse: auto-expanded if `preferredBooks().length < 4`; otherwise collapsed by default behind a `>= 44px` accessible toggle button (`aria-expanded`) so the user's chosen language dominates the viewport while keeping all original editions 1 click away.
     - Pass `[showLanguageBadge]="true"` to `<app-explore-book-card>` inside the bottom section so readers can spot `EN`, `FR`, etc. at a glance.

## Verification

- `npm run test:file -- src/app/features/explore/utils/author-bibliography.utils.spec.ts`
- `npm run test:file -- src/app/features/explore/services/author-profile.service.spec.ts`
- `npm run test:file -- src/app/features/explore/components/author-detail-modal/author-detail-modal.spec.ts`
- `npm run verify:fast:quiet`
