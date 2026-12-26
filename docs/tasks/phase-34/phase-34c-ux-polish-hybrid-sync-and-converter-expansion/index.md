# Phase 34C: UX Polish, Scroll Fluidity, Hybrid Audiobook Sync & Converter Expansion

> **Target Release Version:** `3.6.0` (shared across Phases 32, 33A, 33B, 34A, 34B & 34C — **do NOT bump `package.json` or `package-lock.json`**)
> **Status:** Completed
> **Target Branch:** `feat/phase-34c-ux-polish-hybrid-sync-and-converter`

---

## Overview

Phase 34C consolidates post-Phase 34 UX polish, rendering performance fixes, expanded local format conversion, and a precision bidirectional hybrid reading ↔ audiobook synchronization system under `v3.6.0`:

1. **`/books` Scroll Fluidity:** Eliminates layout-wake-up jank and scrollbar micro-jumps caused by per-card `content-visibility: auto; contain-intrinsic-size: auto 340px`, redundant nested `@container` queries, and heavy mid-scroll hover box-shadow repaints on the already progressively windowed 36-card catalog grid.
2. **Wider Desktop Book Modals:** Expands `BookDetailModal` (`max-w-6xl`, wider left editorial rail) and `BookCreateModal` / `BookEditModal` (`max-w-5xl`, wider left cover column) on desktop viewports for balanced 2-column ergonomics.
3. **Audiobook Player Visual Polish:** Adds comfortable spacing between the 3 transport buttons in `<app-audiobook-mini-player>` so hover states never crowd, and upgrades the `/listen/:id` scrubber to the full Feline SVG wound yarn-ball motif (`feline-yarn-ball-svg` + rotating thread) matching `<app-yarn-progress-bar>`.
4. **Converter Modal Bottom-Sheet Animation & Expanded Output Formats:** Adds a GPU-composited slide-up-from-bottom + backdrop-blur entrance/exit animation (bottom-anchored on both mobile and desktop viewports to evaluate the pattern app-wide) in lazy component CSS with strict `reducedMotion` guards, and expands pure-TS Web Worker writers to support `.fb2`, `.rtf`, and DRM-free uncompressed `.mobi` (PalmDOC/MOBI 6) outputs.
5. **Bidirectional Hybrid Reading ↔ Audiobook Sync & Activity Precision:** Introduces internal high-precision decimal progress tracking (hidden in main UI, shown in Activity detail), non-destructive choice prompts with rollback to the previous audiobook position, bidirectional sync back to physical/eBook pages **without** inflating physical `pagesRead` statistics, and rich Activity session rows showing listening duration + equivalent decimal `%` tramo (and decimal `%` tramo for page-reading logs).
6. **Health & Bundle Headroom:** Keeps initial production bundle strictly `<= 985 kB` (targeting `< 980 kB` headroom) and resolves the pre-existing `quote-card-preview-modal.spec.ts` Vitest/jsdom Blob test failure.

---

## Atomic Tasks

- [x] **[Task 34C.1](task-34c.1-scroll-fluidity-modal-widths-and-player-polish.md):** `/books` Scroll Fluidity, Wider Desktop Modals, Audiobook Mini/Full Player Polish & Pre-existing Test Fix
- [x] **[Task 34C.2](task-34c.2-converter-animation-and-extended-writers.md):** Converter Modal Bottom-Sheet Animation & Expanded Pure-TS Writers (`.fb2`, `.rtf`, `.mobi`)
- [x] **[Task 34C.3](task-34c.3-hybrid-reading-audiobook-sync-and-activity.md):** Bidirectional Hybrid Reading ↔ Audiobook Sync (With Rollback, Non-Counted Pages & Activity Decimal `%`)
- [x] **[Task 34C.4](task-34c.4-e2e-verification-and-tier2-closeout.md):** Multi-Viewport Playwright E2E, Full Verification & Tier-2 Docs Closeout (`v3.6.0`)

---

## Suggested Model Routing

- **Gemini Helium (Medium):** Task 34C.1, Task 34C.4 (E2E)
- **Gemini Helium (High):** Task 34C.2 (binary MOBI/FB2/RTF writers + worker), Task 34C.3 (hybrid sync domain/schemas/services/activity)
- **Gemini Neon (Medium):** Tier-2 documentation closeout & audit

---

## Global Invariants

- **Version Lock:** Keep `package.json` and `package-lock.json` at `3.6.0`.
- **Bundle Budget:** Initial bundle MUST stay `<= 985 kB` (all new converter/modal CSS stays lazy inside component stylesheets; zero new initial-chunk dependencies).
- **Reduced Motion:** Every new animation, yarn rotation, and hover transform MUST honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
- **WCAG 2.1 AA:** Touch targets `>= 44×44px`, zero horizontal overflow down to `320px–375px`, full keyboard & ARIA support.
- **Data Integrity:** Zod v4 (`import * as z from 'zod'`) with explicit `.min()`/`.max()` bounds on all new optional fields; full backwards compatibility with existing IndexedDB records and JSON/`.ZIP` backups.
