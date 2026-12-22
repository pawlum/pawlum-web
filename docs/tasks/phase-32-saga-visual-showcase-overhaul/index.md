# Phase 32: Saga Visual Showcase & Detail Modal Overhaul

- **Status:** Future Roadmap Concept (Deferred by user — run `/grill-me` to capture visual design ideas before breaking down into tasks)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Reimagine how sagas and series are visually presented both in the `/series` gallery page and inside the `SagaDetailModal`, elevating cover presentation, chronological volume storytelling, progress clarity, and mobile/desktop spatial ergonomics.

---

## Planned Exploration Areas (For `/grill-me`)

1. **`/series` Gallery Presentation:**
   - Explore richer visual layouts (e.g., stacked/fanned book spines, immersive cover banners, refined Bento hierarchy, completion ribbons, and optional view-density modes mirroring `/books`).
   - Preserve `content-visibility: auto`, progressive windowing, and `--book-tint` adaptive cover harmony (honoring `adaptiveCoverTint` and `reducedMotion`).
2. **`SagaDetailModal` Redesign:**
   - Rework the saga detail modal into a spacious editorial showcase with clearer volume progression, missing-volume gap callouts, reading-order timeline, saga-level stats (pages, hours, average rating), and streamlined bulk linking / editing controls.
   - Maintain WCAG 2.1 AA ergonomics and zero horizontal overflow down to `320px`.
