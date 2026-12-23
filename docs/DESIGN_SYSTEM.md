# Design System & UI Architecture

> **Single Source of Truth** for Pawlum's Tailwind CSS v4 visual tokens, responsive breakpoints, asymmetric navigation shell, and accessibility standards.

---

## 1. Visual Identity & Surfaces

Pawlum uses **Tailwind CSS v4** (`@import 'tailwindcss';` in `src/styles.css`) with class-based dark mode enabled via:

```css
@custom-variant dark (&:where(.dark, .dark *));
```

### 3-Axis Theme Engine (`html[data-theme-pack]` × `html[data-color-mode]` × `html[data-accent]`)

Defined across modular stylesheets under `src/styles/` (`fonts.css`, `tokens.base.css`, `accents.css`, `themes/{editorial,minimal,feline}.theme.css`) and typed via `THEME_PACK_REGISTRY` (`src/app/core/models/theme-pack.model.ts`, with future-ready `tier: 'free' | 'pro'`):

| Theme Pack (`data-theme-pack`) | Light Canvas / Card   | Dark Canvas / Card    | Pure AMOLED Canvas        | Default Accent       | Offline Typography (`src/styles/fonts.css`)                            |
| :----------------------------- | :-------------------- | :-------------------- | :------------------------ | :------------------- | :--------------------------------------------------------------------- |
| **`editorial`**                | `#f6f4ef` / `#fcfbf8` | `#111010` / `#1a1817` | `#000000` (keeps `.dark`) | `blue` (`#2563eb`)   | `Plus Jakarta Sans Variable` + `Newsreader Variable` + `IBM Plex Mono` |
| **`minimal`**                  | `#f8f8f7` / `#ffffff` | `#0f1011` / `#161719` | `#000000` (keeps `.dark`) | `indigo` (`#4f46e5`) | `Instrument Sans Variable` + `IBM Plex Mono`                           |
| **`feline` (default)**         | `#faf5eb` / `#fffdf8` | `#161210` / `#211c18` | `#000000` (keeps `.dark`) | `amber` (`#b45309`)  | `Plus Jakarta Sans Variable` + `Fraunces Variable` + `IBM Plex Mono`   |

- **Color Mode (`data-color-mode`):** `light` | `dark` | `amoled` | `system`. Pure AMOLED keeps `html.dark` active for Tailwind `dark:` utilities while overriding surfaces to true black.
- **Offline Fonts:** 5 Latin `.woff2` subsets vendored locally in `public/fonts/` (`font-display: swap`, CSP `font-src 'self'`, cached via `ngsw-config.json`). Zero external Google Fonts requests.
- **Brand Mark:** `<app-brand-logo>` renders the permanent full-color Cat-Reading-Book vector emblem (`viewBox="0 0 64 64"`) identically across every Theme Pack (never auto-monochrome).
- **Pre-Paint Anti-FOUC:** `public/theme-init.js` synchronously restores `themePack`, `colorMode`, `accent`, `reducedMotion`, and `contentWidth` before first paint.

### Surface Hierarchy (Warm Modern Editorial `@theme`)

| Role                                       | Light Mode (Warm Paper/Stone)                                                               | Dark Mode (Warm Charcoal)                        |
| :----------------------------------------- | :------------------------------------------------------------------------------------------ | :----------------------------------------------- |
| **App Canvas**                             | `bg-canvas` (`#f6f4ef` / `text-ink`)                                                        | `dark` (`#111010` / `text-ink`)                  |
| **Elevated Card / Dock / Modal**           | `bg-surface` (`#fcfbf8` / `border-subtle`)                                                  | `dark` (`#1a1817` / `border-subtle`)             |
| **Subtle Surface / Input**                 | `bg-surface-subtle` (`border-subtle`)                                                       | `dark` (`bg-surface-subtle` / `border-subtle`)   |
| **Primary Brand Accent (`[data-accent]`)** | `bg-accent hover:bg-accent-hover text-white` (`blue`, `indigo`, `emerald`, `amber`, `rose`) | Same WCAG AA token variables per `[data-accent]` |
| **Active Nav Pill**                        | `bg-accent-soft text-accent-soft-text`                                                      | `bg-accent-soft text-accent-soft-text`           |
| **Adaptive Cover Tint (`--book-tint`)**    | `CoverColorService` `8%–14%` ambient wash                                                   | `CoverColorService` `14%–22%` ambient wash       |

### Status Badge Tokens (`BOOK_STATUS_CONFIG`)

Defined centrally in `src/app/features/books/models/book.model.ts`:

- `pending`: Amber (`bg-amber-50 text-amber-700 border-amber-200` / `bg-amber-500`)
- `reading`: Blue (`bg-blue-50 text-blue-700 border-blue-200` / `bg-blue-500`)
- `completed`: Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200` / `bg-emerald-500`)
- `abandoned`: Rose (`bg-rose-50 text-rose-700 border-rose-200` / `bg-rose-500`)

### Semantic Design Tokens (`src/styles.css` `:root`)

Centralized layout and geometry custom properties allow future themes and density modes (`html[data-theme='...']`, `html[data-density='...']`) to override spacing, radii, control heights, and overlay dimensions from a single source of truth:

| Category            | Tokens & Defaults                                                                                                                                                       |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Spacing Rhythm**  | `--space-section-gap: 1.5rem`, `--space-card-padding: 1.25rem` (`1.5rem` at `>= 640px`), `--space-group-gap: 1rem`, `--space-field-gap: 0.5rem`, `--space-row-py: 1rem` |
| **Border Radii**    | `--radius-card: 1rem`, `--radius-modal: 1rem`, `--radius-control: 0.75rem`, `--radius-option: 0.5rem`, `--radius-pill: 9999px`                                          |
| **Control Heights** | `--control-height-sm: 2.375rem` (`38px`), `--control-height-md: 2.75rem` (`44px`)                                                                                       |
| **Modal Widths**    | `--modal-width-md: 42rem`, `--modal-width-lg: 56rem` (`max-w-4xl`), `--modal-width-xl: 64rem` (`max-w-5xl`)                                                             |
| **Page Width**      | `--page-max-width`: `1720px` (`standard` default), `2048px` (`wide`), `100%` (`fluid`) via `html[data-content-width]` (`theme-init.js` anti-FOUC)                       |
| **Overlays**        | `--ui-select-max-height: 24rem` (`384px`), `--mobile-dock-clearance: 5.5rem`                                                                                            |

- **Adoption Rule:** All new and touched components MUST consume these semantic tokens (`gap-[var(--space-field-gap)]`, `p-[var(--space-card-padding)]`, `rounded-[var(--radius-card)]`, etc.). Legacy components migrate incrementally in Phase 29.

---

## 2. Responsive Breakpoints & Asymmetric Shell

| Viewport                                       | Breakpoint                                                          | Navigation Pattern                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Layout Rules                                                                                                                                                                                                                                                                                      |
| :--------------------------------------------- | :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Ultra-Small Mobile**                         | `< 360px`                                                           | Unified floating `BottomNavComponent` (`bottom` default or `top` via drag/menu, `>= 44px` hit targets, `<app-brand-logo>` overflow menu)                                                                                                                                                                                                                                                                                                                                                                                            | Book cards stack vertically (`max-[359px]:flex-col`), cover switches to `aspect-[5/2]`                                                                                                                                                                                                            |
| **Mobile**                                     | `< 768px` (`< md`)                                                  | Unified floating `BottomNavComponent` (`top`/`bottom` edge, `env(safe-area-inset-*)`) + `md:hidden` `Libros \| Sagas` segmented switcher                                                                                                                                                                                                                                                                                                                                                                                            | Dynamic main shell clearance for `top` or `bottom` dock                                                                                                                                                                                                                                           |
| **Tablet & Desktop**                           | `>= 768px` (`md:`)                                                  | 4-edge dockable `SidebarComponent` (`left`/`right` `68px` ↔ `240px` or `top`/`bottom` floating horizontal dock) via drag-and-snap or popover, consuming `--surface-dock`, `--radius-dock`, `--shadow-dock`                                                                                                                                                                                                                                                                                                                          | Both `app-sidebar` host and `app.html` align strictly on `hidden md:flex` and dynamic edge offsets. `/series` uses a 12-column variable-scale Bento grid (`1×1` / `2×1` / `2×2`)                                                                                                                  |
| **Contextual Top Header (`<app-top-header>`)** | All primary routes (`/`, `/books`, `/series`, `/explore`, `/stats`) | Single-row `56px` sticky bar (`bg-canvas/90 backdrop-blur-md`) with `Ctrl+K` quick-search trigger (flush-left when desktop dock is `top`), interactive progressive flame streak pill (`<app-streak-flame-icon>` opening `@defer` `<app-reading-streak-modal>`), and `+ Add Book` CTA (deduplicated from desktop `SidebarComponent` when visible). Desktop brand logo appears only when desktop dock is `bottom`. Auto-hidden on `/reader/:id`, `/settings`, `/about`, and `/books/:id`; opt-out via `showTopHeader` in `/settings`. | `>= 44×44px` hit targets, compact `28px` logo + icon actions down to `320px` with zero horizontal overflow; sticks at `top-20` when dock is snapped to `top`.                                                                                                                                     |
| **Distraction-Free Reader (`/reader/:id`)**    | All (`320px–1440px+`)                                               | Global `SidebarComponent` and `BottomNavComponent` hidden via `UiStateService.isReaderMode`; collapsible auto-hiding HUD (`autoHideHud`), explicit Hide/Show corner pill, mobile Bookmarks parity & slide-over drawers                                                                                                                                                                                                                                                                                                              | Full `100dvh` viewport with `env(safe-area-inset-*)`, viewport-normalized `30%/40%/30%` tap zones, safe vertical margins, `2px` hairline progress when hidden, 5 reading themes (`auto`, `paper`, `sepia`, `night`, `midnight`), paginated (1/2 cols) & continuous scroll, `reducedMotion` guards |

---

## 3. Modals, Focus & Accessibility (WCAG 2.1 AA)

- **Scroll Lock:** Opening any modal increments `UiStateService.acquireScrollLock()` (adding `overflow-hidden` to `document.body` while active locks > 0) and calls `releaseScrollLock()` in `ngOnDestroy()` so stacked modals never unlock prematurely.
- **Shared Modal Styles:** Modal animations (`.modal-backdrop`, `.modal-panel`) and form controls (`.field-label`, `.field-input`, `.field-select`, `.cover-dropzone`) live centrally in `src/styles.css` under `@layer components`.
- **Keyboard Closure:** Modals bind `(document:keydown.escape)` via `host` metadata and verify `event.target === event.currentTarget` for backdrop clicks.
- **Programmatic Focus:** Focus the primary input on open via `viewChild()` + `queueMicrotask` (never use the HTML `autofocus` attribute).
- **Focus Ring:** Interactive buttons and links enforce `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`.
- **Touch Targets:** Minimum clickable area of `44x44px` across mobile controls.
- **In-App Confirmation Dialog (`<app-confirm-dialog>`):** Mounted once in the root shell (`App`) at `z-[70]` with `role="alertdialog"`, `aria-modal="true"`, severity badges (`danger`, `warning`, `info`), optional contextual entity preview cards (`coverUrl`, `title`, `subtitle`, `badge`), optional minor-action suppression checkbox, and focus management (`Cancel`/`Confirm`). Zero native `window.confirm()` calls are permitted.
- **Custom Theme-Aware Select (`<app-ui-select>`):** Replaces OS-native `<select>` popups app-wide (`default`, `subtle`, `segment` variants) with full WAI-ARIA `combobox`/`listbox` keyboard navigation, viewport collision flipping, and explicit `id`/`name` form wiring.
- **Wide Desktop Editorial Surfaces & 4-Option Analytics Bar:** `BookDetailModal` (`max-w-5xl` 2-column desktop + compact mobile cover-side hero), `BookCreateModal`/`BookEditModal` (`max-w-4xl` 2-column desktop), `/settings` (`max-w-7xl` with 2-row Portability studio & tonal external-platform actions), and `/stats` (`AnalyticsHeaderComponent` unified 4-option segmented period bar integrating Specific Year).
- **Data Health Auditor (`<app-data-health-section>`):** Embedded in `/settings?tab=data` with a reactive health score badge (`100% Saludable` emerald / amber / rose), 4-category summary cards, expandable issue accordions, and 1-click auto-fix controls.
- **Master-Detail Categorized `/settings` Shell:** Uses a `lg:grid-cols-[240px_minmax(0,1fr)]` sticky vertical category sidebar on desktop (`>= 1024px`) and a zero-scroll Adaptive Bento 2-column category grid (`grid-cols-2`, with the 5th `Avanzado y sistema` card spanning `col-span-2`) on mobile/tablet (`< 1024px`, preventing double-sidebar compression alongside the global shell sidebar at `768px`), paired with semantic rose styling for `Avanzado y sistema` (without inflating container height), bilingual instant settings search with a single clear action + `Escape`, and `?tab=` deep-link synchronization.
- **UI Symmetry, `<kbd>` Keycaps & Single-Row Shelves:** Action toolbars and modal CTAs MUST span symmetrically across mobile (`375px–412px`, zero orphan wraps) with pre-collision breakpoints (`~750px–780px`) before header clusters collide with subtitles. Keyboard shortcut hints render keys inside distinct styled `<kbd>` badges (`border`, `bg-surface`, `font-mono`, subtle shadow) separated from action labels. Curated horizontal book shelves stay on a single row with `.no-scrollbar` + subtle edge fade / desktop chevron affordances while preserving native mobile swipe.

---

## 4. Rendering Performance Rules

- **No `transition-all`:** Use discrete property transitions (`transition-colors`, `transition-opacity`, `transition-[width]`, `transition-[margin]`, `transition-transform`, `transition-[height]`, `transition-[height,background-color]`, `transition-[transform,background-color,box-shadow]`).
- **Editorial Route Transitions & Hover Craft:** `withViewTransitions({ skipInitialTransition: true })` pins desktop/mobile docks via `view-transition-name` while cross-fading route content; pointer hover elevations (`@media (hover: hover)`) and tactile button/card helpers (`.editorial-hover-card`, `.btn-tactile`, `.book-tint-card[data-book-tint-active='true']:hover`, `.book-tint-row[data-book-tint-active='true']:hover`) intensify `--book-tint` with zero runtime JS overhead while falling back to neutral hover surfaces when `adaptiveCoverTint` is disabled, and are neutralized under both `@media (prefers-reduced-motion: reduce)` and manual `html[data-reduced-motion="reduce"]` override.
- **Mobile Viewport Containment (`overflow-x: clip` + `min-w-0`):** Root shell `<main>`, mobile dock (`BottomNavComponent`), and Bento/card grid columns enforce `min-w-0` and `overflow-x: clip` (preserving `position: sticky`) so long titles, tag strips, and card quick-action bars wrap cleanly without triggering horizontal or dock overflow at `320px–390px`.
- **Native SVG & CSS Visualizations:** Analytics charts (velocity bars/cumulative area, 365-day activity heatmap using `--accent-primary` color-mix levels, format donut, status stacked bar, rating histogram, weekday pace) use pure reactive SVG/CSS with zero external chart libraries and wrapping pill controls for `320px` overflow safety, while the Reading Card and Quote Card Canvas exporters (`quote-card-export.utils.ts`, 4 editorial styles × 3 aspect ratios `1:1` / `4:5` / `9:16`) use high-contrast curated theme palettes honoring `adaptiveCoverTint` and `reducedMotion`.
- **Modular Analytics Studio Bento Grid (`/stats`):** Uses a `@container grid-cols-1 gap-6 xl:grid-cols-2` layout where registered widgets support `compact` (`xl:col-span-1`) and `full` (`xl:col-span-2`) spans. Default `editorial` preset promotes `goal-projection` and `library-composition` to `full` span and pairs `genre-distribution` + `top-authors` side-by-side with `h-full` uniform row height matching, while Format Distribution uses `@container` queries (`@[700px]`, `@[460px]`) and `flex-wrap` + `whitespace-nowrap` legend rows to prevent label truncation. Customize Mode wraps widgets in `.analytics-widget-frame` (`border-2 border-dashed border-accent-border/80 bg-surface-subtle/40`) with accessible drag handles, Move Up/Down buttons, span toggles, and a restore tray for hidden widgets.
- **365-Day Heatmap Accent Ramp:** Activity cells scale linearly across 5 opacity stops (`0` subtle surface, `25%`, `50%`, `75%`, `100%`) derived from `var(--color-accent)` so the heatmap adapts automatically to all 5 brand accent palettes and light/dark themes.
- **Theme-Aware Dashboard Motifs & Reading Familiar (`Phase 30B`):** All Dashboard widgets preserve identical semantic copy (`es`/`en`) and DOM structure across theme packs; decorative motifs activate strictly when `ThemeService.themePack() === 'feline'`:
  - _Last 30 Days Activity (`<app-monthly-activity-widget>`):_ Accent-opacity squares in `editorial`/`minimal` (`data-cell-style="square"`); shared `<symbol id="pawlum-paw-cell">` cat-paw micro-SVGs across 5 opacity stops in `feline` (`data-cell-style="paw"`).
  - _Currently Reading Hero (`<app-yarn-progress-bar>`):_ Minimalist bar in `editorial`/`minimal`; subtle border-matched top-edge ear frame (`feline-hero-ears`) and thread + yarn-ball progress indicator (`yarn-ball-indicator`) in `feline`.
  - _Quick Discovery Shelf (`<app-discovery-shelf-widget>`):_ `@defer (on viewport)` horizontal `scroll-snap` carousel on mobile / 4–5 column shelf on desktop, architectural hairline ledge in `editorial`/`minimal` vs. warm wooden plank (`.feline-wood-plank`) with botanical/book SVG bookends in `feline`. Respects `offlineMode()` with zero remote requests via unread TBR library fallback and is governed by `showDashboardDiscoveryShelf`.
  - _Orange Cat Reading Familiar (`<app-reading-familiar>` in `@shared`):_ Single corner companion at `z-30` available across any Theme Pack (governed by `readingFamiliarMode`, persisted `readingFamiliarCollapsed`, and freely draggable within viewport margins in Phase 30D). Desktop (`>= 768px`) offsets cleanly around bottom/right docks, toasts, and banners and collapses to a `44×44px` circular avatar. Mobile (`< 768px`) defaults to a `44×44px` floating chip with dismissible popover and hides whenever `hasOverlayAbove()` is true. Always removed from DOM inside `/reader/:id`. Idle animations (`familiar-breathe`, `familiar-ear-twitch`, `familiar-yarn-roll`, `familiar-sleep-z`) freeze completely under both `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
- **List Containment & Paint Margin:** Catalog cards apply `contain: layout style paint; content-visibility: auto;` with an expanded paint box (`padding: 6px 4px 10px; margin: -6px -4px -10px;`) on `.catalog-card-contain` so `-3px` hover lift borders and shadows never clip against the containment boundary.
- **Deferred Heavy Modals, Pure SVG Icons & Lazy eBook Engine:** Secondary modals (`BookDetailModal`, `BookEditModal`, `ReadingLogEditor`, `SagaDetailModal`, `BookCreateModal`, `EbookAttachModal`, `QuoteCardPreviewModal`, `CommandPaletteComponent`) and below-the-fold `/stats` Bento widgets load lazily via `@defer`, UI icons render via the zero-overhead pure SVG `<svg [lucideIcon]>` directive (`src/app/core/icons/`), and `foliate-js` is dynamically imported only on eBook upload/inspection to keep initial route bundles well within the `850kB`/`950kB` production budget.
- **Accessibility Landmarks, Command Palette & Action Toasts:** Root `app.html` exposes a WCAG `sr-only focus:not-sr-only` Skip-to-Main link (`skip-to-main-link` $\to$ `#main-content` with `tabindex="-1"`), `CommandPaletteComponent` (`Ctrl/Cmd+K`, `?`) respects `html[data-reduced-motion='reduce']`, and global `UiStateService` Undo toasts (`[data-testid="global-toast-action-btn"]`) use `min-h-[44px]`-safe touch targets and discrete opacity/transform transitions.
- **Image Optimization:** Cover uploads compress to WebP/JPEG (`<= 400px`, `0.75` quality) via `ImageOptimizerService`, while bulk cover enrichment enforces an anti-placeholder dimension guard (`>= 80x120px`); cover `<img>` tags include `loading="lazy"` and `decoding="async"`.

---

## 5. New Feature Governance Checklist

Before merging any new UI feature, micro-interaction, or background capability (see `AGENTS.md` Rule 11):

1. **Settings Relevance:** Decide whether the capability belongs in `/settings` (`AppPreferencesService` + Zod schema + `SETTINGS_SEARCH_ENTRIES` + `es`/`en` i18n).
2. **Reduced-Motion Compliance:** Verify that animations, transforms, and intense hover color shifts are neutralized under both `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
3. **Preference Fallbacks:** Verify clean neutral styling when `adaptiveCoverTint` is off and zero external requests when `offlineMode` is on.
