# Phase 29B: Explore & Discovery Hub (`/explore`), Free Book/Author Search, Daily Trending/New Releases & Local Taste Recommendations

- **Status:** Planned (Follows Phase 29A)
- **Target Version:** `v3.4.0`
- **Scope:** Introduce a dedicated Local-First `/explore` discovery experience featuring free book & author search (read-only metadata inspection + 1-click library addition), auto-refreshing daily New Releases and Top 10 → Top 50 Trending lists, an intelligent local taste-based **"For You"** recommendations engine (designed with an extensible provider interface for future opt-in AI/cloud recommendations), full `/settings` governance, and mobile dock integration.

---

## 1. Key Product & Architecture Decisions (Locked via `/grill-me`)

1. **Navigation & Mobile Dock:**
   - Desktop `SidebarComponent`: add **Explore** (`/explore`, `Compass` icon) to primary navigation.
   - Mobile `BottomNavComponent`: replace the `/settings` icon on the main dock row with `/explore`, and move **Settings** (`/settings`) into the brand-logo overflow popover menu.
2. **Discovery Language & Region Default:**
   - Default to the active app UI language (`es` / `en`) via `exploreLanguageScope: 'app' | 'es' | 'en' | 'global'`, with an inline quick-filter bar in `/explore` and persistent control in `/settings`.
3. **Configurable Auto-Refresh & Caching:**
   - Persisted in `AppPreferencesService` (Zod-validated): `exploreRefreshFrequency: 'daily' | 'weekly' | 'manual' | 'off'` (`'daily'` default), `exploreRecommendationsEnabled: boolean` (`true` default), `exploreLanguageScope` (`'app'` default).
   - Stored in IndexedDB v8 `metadataCache` with TTL matching the selected cadence (24h daily / 7d weekly) plus a manual refresh action and cache clear option in `/settings`.
4. **Offline Mode Resilience:**
   - When `appPreferences.offlineMode()` is `true` or the browser is offline, `/explore` renders cached IndexedDB sections with a clear **"Offline · Cached data"** banner and disables live network search/refresh; if no cache exists, displays a clean offline empty state with a shortcut to `/settings?tab=privacy`.
5. **Local Reader Taste Engine + Extensible Provider Contract:**
   - Define a clean `ExploreRecommendationsProvider` interface so `LocalHeuristicRecommendationsProvider` (100% local, zero telemetry, leveraging top genres, `>= 4★` authors, cached local authors for instant search/chips, and excluding owned + `discarded` books) runs today while allowing future opt-in cloud/subscription AI recommenders to plug in cleanly without UI rewrites.

---

## 2. Atomic Tasks

- [ ] **[Task 29B.1: Explore Preferences, `/settings` Governance, Routing & Mobile Dock Update](task-29b.1-explore-preferences-settings-and-navigation-dock.md)**
- [ ] **[Task 29B.2: Explore Discovery Providers (Trending Top 10/50, New Releases) & Daily Cache](task-29b.2-explore-discovery-providers-and-daily-cache.md)**
- [ ] **[Task 29B.3: Local Reader Taste Profile, Author Cache & Extensible Recommendations Engine](task-29b.3-local-reader-profile-and-recommendations-engine.md)**
- [ ] **[Task 29B.4: `/explore` Page — Free Book/Author Search, Author View & Discovery Carousels](task-29b.4-explore-page-free-search-author-view-and-carousels.md)**
- [ ] **[Task 29B.5: Explore Book Preview Modal & 1-Click Quick Library Addition](task-29b.5-explore-book-preview-modal-and-quick-library-add.md)**
- [ ] **[Task 29B.6: Bilingual i18n, Offline Resilience, Reduced-Motion & Playwright E2E](task-29b.6-explore-i18n-offline-resilience-and-e2e.md)**

---

## 3. Verification Gate

- Unit/component specs via `npm run test:file -- <spec>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
