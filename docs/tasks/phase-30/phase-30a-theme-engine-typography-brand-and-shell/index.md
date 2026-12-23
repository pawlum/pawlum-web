# Phase 30A: Multi-Theme Token Engine, Offline Typography, Pawlum Identity & Shell Polish

- **Status:** Completed (`v3.5.0`)
- **Target Version:** `v3.5.0`
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Goal:** Establish a scalable, professional **3-Axis CSS Variable Theme Engine** (`data-theme-pack` × `data-color-mode` including **Pure AMOLED** × `data-accent`) so Pawlum can support multiple distinctive visual identities (free core packs today + future paid/subscription packs tomorrow) without duplicating component HTML. Pair it with bundled **100% offline local typography** per theme, Pawlum's new **official Cat-Reading-Book SVG brand logo**, refined dock aesthetics, and a lightweight **contextual top header bar** engineered for desktop and `320px+` mobile ergonomics.

---

## 1. Locked Architecture & Design Decisions

1. **3-Axis Orthogonal Theme Engine (`html` Attributes):**
   - **Axis 1 — Theme Pack (`html[data-theme-pack]`):** Controls 5 CSS token layers per theme file: (a) surfaces/borders/ink across Light, Dark & Pure AMOLED, (b) geometry/radii/spacing, (c) elevation/shadows/backdrop blur, (d) display/body/mono typography & tracking, and (e) theme micro-motif variables (`--motif-style`, `--hover-lift`).
   - **Axis 2 — Color Mode (`html.dark` + `html[data-color-mode='light|dark|amoled']`):** Extends `ThemeMode` to `'light' | 'dark' | 'amoled' | 'system'`. Pure AMOLED keeps `.dark` active for Tailwind `dark:` utilities while overriding surfaces to true black (`#000000` canvas, `#0b0b0c` card, subtle hairline borders).
   - **Axis 3 — Brand Accent (`html[data-accent]`):** Preserves the 5 WCAG AA accent palettes (`blue`, `indigo`, `emerald`, `amber`, `rose`) plus an optional theme-recommended default accent when switching packs (while always allowing manual override).
2. **Initial 3 Theme Packs (Same DOM, Distinct Craft):**
   - **`editorial` (Default — Preserved):** Keeps Pawlum's current Warm Modern Editorial aesthetic (`#f6f4ef` / `#111010`), cleans up legacy duplicate CSS variable blocks in `src/styles.css`, and adds Pure AMOLED + refined local typography (`Plus Jakarta Sans` + `Newsreader`).
   - **`minimal` (Atelier / Ink & Paper):** Even more stripped-back minimalist style—tighter border radii (`8px–10px`), crisp `1px` hairline borders, zero resting shadows, high whitespace contrast, and monospaced tabular metadata (`Instrument Sans` + `IBM Plex Mono`) so book covers are the sole bursts of color.
   - **`feline` (Pawlum Cozy Feline — Original Identity, Not Leero):** Warm parchment cream light mode, deep cozy charcoal dark mode, true-black golden-touched AMOLED mode, softer organic card radii, warm terracotta/amber default accent, and expressive warm editorial typography (`Fraunces` + `Plus Jakarta Sans`). Unlocks subtle feline visual motifs in Phase 30B while keeping **100% serious, identical UI copy** across all themes (zero "meow/garrapuntos" text gimmicks).
3. **Future-Ready Monetization & Lazy Pack Contract (`THEME_PACK_REGISTRY`):**
   - Central typed registry in `src/app/core/models/theme-pack.model.ts` declaring `id`, `tier: 'free' | 'pro'`, `defaultAccent`, `supportsAmoled`, `motifVariant`, `previewSwatches`, and `fontPairing`.
   - Modular CSS files under `src/styles/tokens.base.css`, `src/styles/accents.css`, and `src/styles/themes/{editorial,minimal,feline}.theme.css` imported cleanly from `src/styles.css` (and structured so future heavy/premium theme packs can load lazily without bloating the initial bundle).
   - Zero-FOUC pre-paint initialization in `public/theme-init.js` covering `themePack`, `colorMode` (`light | dark | amoled | system`), `accent`, `reducedMotion`, and `contentWidth`.
4. **100% Offline Local Typography:**
   - Bundle `.woff2` Latin subsets locally (via `@fontsource` or vendored `public/fonts/` with `@font-face` + `font-display: swap`), zero remote Google Fonts requests, strictly compliant with `offlineMode` and CSP (`font-src 'self'`).
   - Enforce `font-variant-numeric: tabular-nums` utility support for numeric metrics and counters.
5. **Official Pawlum Brand Identity (Cat Holding / Reading a Book):**
   - Replace the legacy stacked-books icon in `BrandLogoComponent`, `public/favicon.svg`, `public/favicon.ico`, and PWA icons (`public/icons/`) with a clean, scalable vector **Cat-Reading-Book** emblem.
   - Theme-aware rendering in `BrandLogoComponent`: warm color variant for `feline` / PWA / light hero contexts, and refined monochrome/minimalist stroke variant for `minimal` (and clean editorial styling for `editorial`).
6. **Dock Aesthetic Refinement & Contextual Top Header Bar:**
   - Refine `SidebarComponent` (horizontal & vertical dock modes) and `BottomNavComponent` to consume theme-pack dock tokens (`--surface-dock`, `--shadow-dock`, `--radius-dock`, warm floating capsule polish).
   - Introduce a lightweight, non-duplicative **`TopHeaderComponent`** (`~56px` height) mounted in `App` for the 5 primary workspaces (`/`, `/books`, `/series`, `/explore`, `/stats`) and automatically hidden on `/reader/:id`, `/settings`, and `/about`:
     - **Desktop:** Smart brand logo (shown only when desktop dock is `bottom` so the logo is never duplicated when dock is `left`/`right`/`top`), interactive quick-search bar triggering `CommandPaletteComponent` (`Ctrl+K`), compact live reading streak pill, and primary `+ Add Book` button.
     - **Mobile (`320px+`):** Single-row compact bar (`Logo` + search icon button + compact streak badge + circular `+` button) with `>= 44x44px` hit targets and zero horizontal overflow.
     - **Settings Governance (Rule 11):** Controlled via `showTopHeader` preference in `/settings` (default `true`), searchable in `SETTINGS_SEARCH_ENTRIES`, bilingual `es`/`en`, and 100% compliant with `reducedMotion`.

---

## 2. Atomic Tasks

- [x] **[Task 30A.1: 3-Axis Modular CSS Theme Engine, Pure AMOLED & Zero-FOUC Persistence](task-30a.1-multi-theme-token-engine-and-amoled.md)**
- [x] **[Task 30A.2: Offline Local Typography Pack & Visual Settings Theme Picker](task-30a.2-offline-typography-and-settings-theme-picker.md)**
- [x] **[Task 30A.3: Official Pawlum Cat-Reading-Book Brand Logo, PWA Icons & Dock Polish](task-30a.3-pawlum-cat-book-brand-logo-and-dock-polish.md)**
- [x] **[Task 30A.4: Lightweight Contextual Top Header Bar (Desktop & `320px+` Mobile)](task-30a.4-contextual-top-header-bar-and-mobile-ergonomics.md)**
- [x] **[Task 30A.5: Bilingual i18n Parity, Unit Regressions, Multi-Viewport E2E & Tier-2 Sync](task-30a.5-e2e-verification-and-tier2-sync.md)**

---

## 3. Recommended Model Routing

- **Tasks 30A.1, 30A.2, 30A.3, 30A.4:** `Gemini Helium (High)` (well-specified CSS tokens, Angular Signals components, Zod preferences, and unit tests).
- **Task 30A.5:** `Gemini 4 Neon (Medium)` (multi-viewport Playwright visual/E2E verification, CSP/bundle checks, and Tier-2 documentation sync).

---

## 4. Verification Gate

- Iterate per task with `npm run test:file -- <spec-path>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport Playwright E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
