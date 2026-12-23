# Task 30A.3: Official Pawlum Cat-Reading-Book Brand Logo, PWA Icons & Dock Polish

## Objective

Replace the legacy stacked-books emblem with Pawlum's permanent **Cat-Reading-Book** vector brand identity across `BrandLogoComponent`, favicon, and PWA icons, and elevate the desktop `SidebarComponent` and mobile `BottomNavComponent` docks to consume the new theme-pack dock tokens cleanly across all 4 snap edges.

---

## Target Files & Line Pointers

- `src/app/core/components/brand-logo/brand-logo.ts` (`L1-L70`) & `brand-logo.spec.ts` — Craft a crisp, scalable `viewBox="0 0 64 64"` SVG depicting a friendly orange cat peeking above an open book held by its paws (inspired by the brand concept in `private-docs/EstiloImaginado.jpeg`, engineered cleanly at `16px–512px`). Support theme-aware rendering (`variant` / automatic adaptation via `ThemeService.themePack()`): warm full-color emblem by default (and in `feline`/`editorial`) + refined high-contrast monochrome/line variant option for `minimal`.
- `public/favicon.svg`, `public/favicon.ico`, `public/icons/` (`icon-192x192.png`, `icon-512x512.png`, `apple-touch-icon.png` or manifest icons), `public/manifest.webmanifest`, `src/index.html` (`L1-L28`) — Update browser favicon, touch icon, and PWA manifest icons to the new Pawlum Cat-Reading-Book emblem (keep `theme_color` aligned).
- `src/app/core/components/sidebar/sidebar.html`, `sidebar.css`, `sidebar.ts`, `sidebar.spec.ts` — Upgrade horizontal floating dock (`bottom` / `top`) and vertical sidebar (`left` / `right`) styling to use `--surface-dock`, `--border-subtle`, `--shadow-dock`, and `--radius-dock`, giving the bottom floating dock a refined, balanced pill-capsule proportion and crisp active-route pill across all 3 themes (`editorial`, `minimal`, `feline`) and `amoled`.
- `src/app/core/components/bottom-nav/bottom-nav.html`, `bottom-nav.css`, `bottom-nav.ts`, `bottom-nav.spec.ts` — Align mobile floating dock colors, radii, borders, and active-item capsule with the same theme-pack dock tokens while preserving `>= 44x44px` hit targets, `env(safe-area-inset-*)`, and `320px` overflow safety.

---

## Implementation Requirements

1. **Icon Legibility Across Sizes:**
   - The Cat-Reading-Book SVG must have clean geometric shapes (no tiny hairlines that blur at `16×16` favicon size), subtle rounded silhouette, and clear contrast on both light, dark, and AMOLED backgrounds.
   - Generate matching crisp PNG PWA icons from the master SVG so installed PWAs display the new Pawlum identity immediately.
2. **Dock Polish Without Regressing 4-Edge Drag-and-Snap:**
   - Preserve 100% of existing drag-and-snap behavior (`dock-snap.utils.ts`), collapse toggle (`68px ↔ 240px`), keyboard navigation, and `view-transition-name` pinning.
   - Do **not** add unimplemented nav links (no "Companions" or "Store" tab in Phase 30A).
   - Ensure active nav items meet WCAG 2.1 AA contrast across all 3 theme packs × 3 color modes × 5 accents.
3. **Tests:**
   - Update `brand-logo.spec.ts`, `sidebar.spec.ts`, and `bottom-nav.spec.ts` to verify the new SVG brand emblem, monochrome/color theme adaptation, accessibility labels, and dock rendering.

---

## Acceptance Criteria

- The new Cat-Reading-Book logo renders crisply in the sidebar/dock, mobile menu, browser tab favicon, and PWA manifest icons.
- Desktop bottom/top/left/right docks and mobile bottom nav visibly reflect the active theme pack (`editorial`, `minimal`, `feline`) and `amoled` mode with zero overflow or broken drag-and-snap.
- `npm run test:file -- src/app/core/components/brand-logo/brand-logo.spec.ts` and `npm run verify:fast:quiet` pass.
