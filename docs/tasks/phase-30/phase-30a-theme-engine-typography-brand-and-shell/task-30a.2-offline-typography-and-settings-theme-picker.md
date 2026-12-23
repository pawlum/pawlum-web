# Task 30A.2: Offline Local Typography Pack & Visual Settings Theme Picker

## Objective

Bundle curated **100% offline local `.woff2` font pairings** tailored to each theme pack (`editorial`, `minimal`, `feline`) with zero external network calls, and upgrade `/settings` Appearance (`settings-preferences-section`) with a rich, visual **Theme Pack Picker** + **Pure AMOLED** mode selector, bilingual i18n, and instant settings search entries.

---

## Target Files & Line Pointers

- `package.json` — Add lightweight Latin-subset font packages (`@fontsource-variable/plus-jakarta-sans` or static `@fontsource/plus-jakarta-sans`, `@fontsource/newsreader`, `@fontsource/instrument-sans`, `@fontsource/ibm-plex-mono`, `@fontsource/fraunces`) OR vendored Latin-only `.woff2` subsets under `public/fonts/` (evaluate bundle budget: stay well below Angular's production budget and keep initial CSS fast with `font-display: swap`).
- `src/styles/fonts.css` (new) — `@font-face` declarations with `font-display: swap` and `unicode-range` Latin subsets; wire `--font-sans`, `--font-editorial`, and `--font-mono` per theme pack in `src/styles/themes/*.theme.css`.
- `src/styles.css` (`L1-L35`) — Import `./styles/fonts.css` and add `.tabular-nums` / typography rhythm polish.
- `src/app/features/settings/components/settings-preferences-section/settings-preferences-section.ts` (`L1-L193`) & `settings-preferences-section.html` (`L1-L411`) — Add:
  1. **Visual Theme Pack Selector:** 3 tactile preview cards (`Editorial`, `Minimal`, `Felino`) displaying mini surface/card/accent swatches, typography preview sample (`Aa`), active badge, and keyboard-accessible `role="radiogroup"` / `aria-checked` buttons. Include a clean disabled/future-ready slot pattern only if appropriate (do NOT show fake paywalls in the Open-Source core, just clean extensibility).
  2. **4-Option Color Mode Selector:** `Sistema` / `Claro` / `Oscuro` / `AMOLED puro` (`system` / `light` / `dark` / `amoled`).
  3. **Accent Palette Selector:** Keep the 5 WCAG AA accents with visual indicator when the active accent matches the theme pack's curated default.
- `src/app/features/settings/models/settings-navigation.model.ts` (`L1-L80`) & `settings-search-entries-core.ts` — Register bilingual search entries for Theme Pack / Visual Style and Pure AMOLED mode.
- `src/app/core/i18n/domains/` (`settings.i18n.ts` & `settings.en.i18n.ts`) — Add strictly separated `ES_*` and lazy `EN_*` keys for theme pack names, descriptions, and AMOLED mode.

---

## Implementation Requirements

1. **Strict Offline & CSP Guarantee:**
   - Zero calls to `fonts.googleapis.com` or `fonts.gstatic.com` anywhere in `index.html`, CSS, or JS.
   - Verify `src/index.html` CSP allows `'self'` for fonts (`font-src 'self'` or default `'self'`).
   - Keep font payload lean (target `<= 180 KB` total across Latin `.woff2` weights; never import unused Cyrillic/Greek/Vietnamese subsets).
2. **Reduced-Motion & Accessibility:**
   - Theme preview cards must have `>= 44x44px` touch areas, explicit `focus-visible` rings, clear contrast ratios (WCAG 2.1 AA), and zero bounce/scale animations when `reducedMotion` is active.
   - Form controls must maintain explicit `id`/`name` attributes per `AGENTS.md` Section 6.
3. **Tests:**
   - Update `src/app/features/settings/components/settings-preferences-section/settings-preferences-section.spec.ts` to verify rendering all 3 theme pack cards, switching `themePack`, selecting `amoled`, and verifying `settings-navigation` search matches for `"amoled"`, `"felino"`, `"minimal"`, `"tema"`.

---

## Acceptance Criteria

- Each theme pack renders its distinct local font pairing completely offline (verified with `offlineMode: true` and zero external font requests).
- `/settings` lets users switch between `Editorial`, `Minimal`, and `Felino`, plus `Light`, `Dark`, `AMOLED`, and `System`, with live preview and instant search support in `es` and `en`.
- `npm run test:file -- src/app/features/settings/components/settings-preferences-section/settings-preferences-section.spec.ts` and `npm run verify:fast:quiet` pass.
