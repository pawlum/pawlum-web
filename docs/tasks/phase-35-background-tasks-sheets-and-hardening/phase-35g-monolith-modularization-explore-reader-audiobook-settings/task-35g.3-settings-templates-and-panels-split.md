# Task 35G.3 — Decompose Large Settings Panels & Templates (`<= 400` TS / `<= 500` HTML)

## Objective

Break down the 3 largest Settings UI templates (`settings-catalog-reading-section.{ts,html}` `592/1,039`, `cover-enrichment-section.html` `728`, and `settings-preferences-section.html` `676`) into cohesive standalone `OnPush` sub-section components so every `.ts` file is `<= 400` lines and every `.html` template is `<= 500` lines, preserving 100% of `data-setting-id` highlight anchors, `data-testid`s, and form `id`/`name` accessibility.

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                                     | Extracted Subcomponents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                             Target Lines |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----------------------------------------------------------------------: |
| 1   | `settings-catalog-reading-section.{ts,html}` (`592` TS / `1,039` HTML)   | Extract 3 focused sub-sections under `settings-catalog-reading-section/subsections/`: `settings-catalog-defaults-card.{ts,html}` (default view/sort/format/status, card quick actions/progress, rating reminders, default currency, annual goals editor trigger), `settings-ebook-reader-card.{ts,html}` (eBook metadata merge policy, preserve physical pages, auto-log sessions, reader typography/theme/margin/shortcuts defaults, reading speed WPM calibration), and `settings-explore-discovery-card.{ts,html}` (`#settings-explore-discovery` refresh frequency, language scope, recommendations toggle, manual refresh & clear cache) — existing `settings-audiobook-section` stays composed cleanly inside the slim shell | Shell `<= 220` TS / `<= 160` HTML; each card `<= 220` TS / `<= 320` HTML |
| 2   | `cover-enrichment-section/cover-enrichment-section.html` (`728`)         | Extract `cover-enrichment-audit-panel.{ts,html}` (missing-fields audit badges, legacy notes migration trigger, metadata auto-sync frequency selector) and `cover-enrichment-results-panel.{ts,html}` (live batch progress/cancel bar, candidate review & visual cover assistant cards)                                                                                                                                                                                                                                                                                                                                                                                                                                             |                          Host `<= 340` HTML; children `<= 260` HTML each |
| 3   | `settings-preferences-section/settings-preferences-section.html` (`676`) | Extract `settings-appearance-theme-card.{ts,html}` (3-card Theme Pack visual picker, light/dark/AMOLED mode, 5 WCAG AA accent swatches, adaptive cover tint, reduced motion) and `settings-shell-layout-card.{ts,html}` (content width, modal drawer side, desktop/mobile dock position, top header toggle, reading familiar mode, dashboard quote recall & discovery shelf toggles)                                                                                                                                                                                                                                                                                                                                               |                          Host `<= 220` HTML; children `<= 280` HTML each |

---

## Implementation Notes

- **CRITICAL:** Preserve every single `data-setting-id="..."`, `id="settings-explore-discovery"`, `data-testid="..."`, and `<input>`/`<select>` `id`/`name` attribute verbatim so `SettingsPage` deep-link highlighting (`?tab=...&setting=...` and `?section=explore`) and all Playwright E2E tests continue passing identically!
- Verify `SettingsPage` CSS `.setting-search-highlight` still targets the extracted sub-section rows via `document.querySelector('[data-setting-id="..."]')`.

---

## Verification

- Verify all Settings component `.ts` files `<= 400` lines and `.html` files `<= 500` lines.
- Run `npm run test:file -- src/app/features/settings/components/` + `npm run verify:quiet`.
- Run Playwright E2E `phase-29c-explore-polish-and-authors.spec.ts`, `phase-30a-theme-engine-and-shell.spec.ts`, and `phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`.
