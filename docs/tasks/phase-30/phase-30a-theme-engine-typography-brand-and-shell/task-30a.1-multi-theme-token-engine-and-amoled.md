# Task 30A.1: 3-Axis Modular CSS Theme Engine, Pure AMOLED & Zero-FOUC Persistence

## Objective

Refactor Pawlum's monolithic stylesheet tokens into a clean, extensible **3-Axis CSS Variable Theme Engine** (`data-theme-pack` × `data-color-mode` [Light / Dark / Pure AMOLED] × `data-accent`), backed by a typed `ThemePackRegistry`, reactive `ThemeService` / `AppPreferencesService` + Zod validation, and synchronous anti-FOUC initialization in `public/theme-init.js`.

---

## Target Files & Line Pointers

- `src/styles.css` (`L1-L260`, `L530-L690`) — Extract base tokens, accent definitions, and theme-pack definitions into modular imports; remove duplicate `--space-*`/`--radius-*` block under `html[data-accent='blue']` (`L128-L156`).
- `src/styles/tokens.base.css` (new) — Shared CSS variable contract (surfaces, borders, ink, shadows, radii, spacing, typography, dock, hover lift, motif variables).
- `src/styles/accents.css` (new) — All 5 WCAG AA `[data-accent]` palettes across light, dark, and AMOLED (`blue`, `indigo`, `emerald`, `amber`, `rose`, plus optional warm terracotta/amber harmony for `feline`).
- `src/styles/themes/editorial.theme.css` (new) — Preserves current Warm Modern Editorial theme + adds Pure AMOLED overrides.
- `src/styles/themes/minimal.theme.css` (new) — Ultra-minimalist Ink & Paper theme (`light`, `dark`, `amoled`): crisp `1px` hairlines, tighter radii (`0.5rem–0.625rem`), zero resting shadows, high whitespace contrast.
- `src/styles/themes/feline.theme.css` (new) — Original cozy feline aesthetic (`light` warm parchment `#faf5eb` / `#fffdf8`, `dark` warm espresso charcoal, `amoled` true black `#000000` with warm amber-tinted borders, softer radii, subtle warm dock/card shadows).
- `src/app/core/models/theme-pack.model.ts` (new) — `ThemePackId = 'editorial' | 'minimal' | 'feline'`, `ThemePackTier = 'free' | 'pro'`, `ThemePackDefinition`, and `THEME_PACK_REGISTRY`.
- `src/app/core/services/theme.service.ts` (`L1-L176`) — Extend `ThemeMode` to `'light' | 'dark' | 'amoled' | 'system'`; add `themePack` signal, `isAmoled` computed, `setThemePack(id, applyRecommendedAccent?)`, `data-theme-pack` + `data-color-mode` DOM sync, and `reset()`.
- `src/app/core/models/app-preferences.model.ts` (`L53-L144`), `src/app/core/schemas/app-preferences.schema.ts` (`L1-L272`), `src/app/core/services/app-preferences.service.ts` (`L43-L160`) — Persist `themePack` (`'editorial'` default) and `themeMode` compatibility inside backup-portable preferences (`Zod` validated).
- `public/theme-init.js` (`L1-L37`) — Synchronously apply `data-theme-pack`, `data-color-mode`, `.dark`, `colorScheme`, and `data-accent` before first paint with zero FOUC.

---

## Implementation Requirements

1. **Pure AMOLED Compatibility:**
   - When `themeMode === 'amoled'`, set `html.classList.add('dark')` AND `html.setAttribute('data-color-mode', 'amoled')` so every existing `dark:` Tailwind utility continues working seamlessly while theme CSS overrides canvas (`#000000`), elevated cards (`#0b0b0c` / `#121214`), and subtle borders.
2. **5-Layer Token Contract (`tokens.base.css`):**
   - Standardize tokens consumed by cards, modals, docks, and headers:
     - Surfaces & Borders: `--surface-canvas`, `--surface-card`, `--surface-elevated`, `--surface-subtle`, `--surface-glass`, `--surface-dock`, `--border-subtle`, `--border-strong`, `--border-width-card`.
     - Elevation: `--shadow-card`, `--shadow-card-hover`, `--shadow-dock`, `--shadow-modal`.
     - Geometry: `--radius-card`, `--radius-modal`, `--radius-control`, `--radius-option`, `--radius-pill`, `--radius-dock`.
     - Typography: `--font-sans`, `--font-editorial`, `--font-mono`, `--heading-tracking`.
     - Motion/Motif: `--hover-lift-y` (forced to `0px` under `reduced-motion`), `--motif-enabled` (`0` or `1`).
3. **Zero Legacy Regressions:**
   - Default values remain `themePack: 'editorial'`, `themeMode: 'system'`, `accent: 'blue'`.
   - `factoryResetAllData()` and `ThemeService.reset()` restore defaults cleanly.
   - Preserve backup/restore compatibility with legacy preferences missing `themePack` or `amoled`.
4. **Unit Tests:**
   - Extend `src/app/core/services/theme.service.spec.ts` to cover `'amoled'` mode (`.dark` + `data-color-mode="amoled"`), `setThemePack()` switching across `editorial`/`minimal`/`feline`, optional recommended accent application, persistence, and `reset()`.
   - Add `src/app/core/models/theme-pack.model.spec.ts` validating registry uniqueness, required swatches, and Zod schema defaults/fallbacks.

---

## Acceptance Criteria

- Switching between `editorial`, `minimal`, and `feline` × `light`, `dark`, `amoled` updates DOM attributes and visual tokens immediately with zero layout shift.
- Reloading the page applies saved `themePack` and `amoled` mode before first paint via `public/theme-init.js`.
- `npm run test:file -- src/app/core/services/theme.service.spec.ts` and `npm run verify:fast:quiet` pass.
