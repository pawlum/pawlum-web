# Task 29B.6: Bilingual i18n, Offline Resilience, Reduced-Motion & Playwright E2E

## Goal

Finalize Phase 29B with complete Spanish (`es`) and lazy English (`en`) translations, polished offline-mode cached/empty states, strict `reducedMotion` verification, Tier-2 documentation sync (when completed), and comprehensive multi-viewport Playwright E2E coverage.

## Target Files & Line Pointers

- `src/app/core/i18n/domains/explore.i18n.ts` (new bilingual domain dictionary)
- `src/app/core/i18n/es.ts` & `src/app/core/i18n/en.ts` (register `explore` domain; keep `en.ts` lazy-loaded)
- `src/app/core/i18n/i18n.types.ts`
- `src/app/features/explore/pages/explore-page/explore-page.html` (offline cached banner + offline empty state with `/settings?tab=privacy` CTA)
- `tests/e2e/phase-29b-explore-discovery.spec.ts` (new multi-viewport E2E spec)

## Requirements

1. **Offline Mode & Network-Offline UX:**
   - When `appPreferences.offlineMode()` is `true` or `networkStatus.isOffline()` is `true`:
     - If cached discovery feeds exist in `metadataCache`: display an inline **"Offline · Showing cached data"** banner, render cached feeds normally, and disable live search/refresh controls with clear helper copy.
     - If no cached feeds exist: display a clean offline empty state explaining that Explore requires network access, with a direct link to `/settings?tab=privacy` (when `offlineMode` is enabled).
2. **Bilingual i18n & Reduced-Motion Audit:**
   - All strings in `/explore`, preview modal, author panel, mobile dock menu, and `/settings` Explore controls translated in both `es` and `en`.
   - Zero `transition-all`, zero animations violating `html[data-reduced-motion='reduce']` or `@media (prefers-reduced-motion: reduce)`.
3. **Playwright E2E Suite (`phase-29b-explore-discovery.spec.ts`):**
   - Intercept external Open Library / Google Books routes with deterministic fixtures (zero flaky live network calls in CI).
   - Verify:
     - Navigation to `/explore` from desktop `Sidebar` and mobile `BottomNav` (plus `/settings` inside mobile overflow menu).
     - Free book & author search, local author quick-chip click, and Top 10 → Top 50 expansion.
     - Book Preview Modal opening, 1-click **Add to Pending**, live **"In library"** badge update, and duplicate prevention.
     - Personalized **"For You"** recommendations excluding owned & `discarded` books.
     - Offline mode behavior (cached data banner + empty state).
     - Zero horizontal overflow at `320px`, `375px`, and `1280px`.

## Acceptance Criteria

- [x] Both `es` and `en` locales render with zero missing keys and `en.ts` remains lazy-loaded.
- [x] `npm run verify:quiet` passes cleanly.
- [x] `npm run test:e2e` passes cleanly including `phase-29b-explore-discovery.spec.ts`.
