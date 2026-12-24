# Task 30F.4 — Discovery Shelf Edge Gradient Fix & Unified Goodreads Import/Export Card

- **Parent Phase:** [Phase 30F](./index.md)
- **Suggested Model Tier:** Tier 1 (`Gemini Helium` Medium)

## Objective

Fix the misaligned side fade gradients on the Dashboard Quick Discovery Shelf and unify Goodreads Import & Export inside the Goodreads migration card in `/settings?tab=data`.

## Scope & Implementation Plan

1. **Fix Discovery Shelf Side Fade Gradients (`DiscoveryShelfWidget`):**
   - Files: `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.html`, `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.css`.
   - Root cause: `.shelf-fade-left` and `.shelf-fade-right` currently span `inset-y-0 left-0/right-0` of the outer container that ALSO holds the negative-margin wooden ledge (`-mx-3 sm:-mx-4`), causing the fade mask to slice vertically across the tabletop while leaving an unfaded strip of wood between the fade and the card edge.
   - Fix: Wrap ONLY `#shelfTrack`, `.shelf-fade-left`, `.shelf-fade-right`, and the desktop left/right scroll chevrons in a dedicated `relative min-w-0` container **above** the theme-aware visual shelf ledge (`feline-shelf-ledge` / `editorial-gallery-ledge` / `minimal-shelf-ledge`).
   - Verify that:
     - Book covers and metadata cards remain seated cleanly on top of the wooden tabletop (preserve `-mt-2` overlap and `z-index` layering so books sit naturally in front of/on the plank).
     - Edge fade gradients smoothly fade only the scrolling book strip at the exact left/right bounds of `#shelfTrack` across Light, Dark, and AMOLED themes, with zero wood peeking awkwardly outside the gradient.

2. **Unify Goodreads Import & Export Inside the Goodreads Card (`ExternalMigrationPanel`):**
   - Files: `src/app/features/settings/components/external-migration-panel/external-migration-panel.html`, `src/app/core/i18n/domains/settings.i18n.ts`, `src/app/core/i18n/domains/settings.en.i18n.ts`.
   - Move the `export-goodreads-csv-btn` button directly inside the `[data-testid="external-source-goodreads"]` `<article>` alongside `import-source-goodreads-btn` (in a clean `mt-auto flex flex-col gap-2` action stack, both `min-h-[44px] w-full`, matching the amber tonal styling for import and a complementary subtle/outline tonal style for export).
   - Remove the separate bottom "Universal Goodreads-compatible CSV Export Strip" container so Goodreads actions are no longer split across the panel.
   - Keep the Goodreads card description concise and clear that Goodreads-compatible CSV works for both import and universal export, and ensure `SETTINGS_SEARCH_ENTRIES` still points to the section cleanly.

## Acceptance Criteria & Verification

- Dashboard `DiscoveryShelfWidget` edge fade gradients align flush with the scrolling book track and never cut awkwardly across the wooden plank or leave stray wood strips outside the fade in Light, Dark, and AMOLED modes.
- In `/settings?tab=data`, both Goodreads Import (`import-source-goodreads-btn`) and Goodreads CSV Export (`export-goodreads-csv-btn`) live inside `[data-testid="external-source-goodreads"]` with symmetric full-width `>= 44px` buttons and zero overflow at `320px–412px`.
- Vitest specs updated/added for `discovery-shelf-widget` and `external-migration-panel`.
- Run `npm run verify:fast:quiet` and mark Task 30F.4 `[x]` in `docs/tasks/phase-30/phase-30f-mobile-ux-polish-presets-and-instant-explore/index.md`.
