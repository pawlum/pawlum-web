# Phase 36: Reading Gamification — XP, Levels, Literary Ranks & Milestones

- **Status:** Future Roadmap Concept (Deferred to Final Phase — Pending `/grill-me`)
- **Primary Goal:** Introduce an engaging, opt-in reading progression system (points/XP, levels, ranks, and milestones) that encourages consistent reading habits while preserving Pawlum's minimalist, editorial, Local-First identity.

---

## Captured Ideas & Design Principles

1. **Habit-Driven Progression (XP & Levels):**
   - Award experience points (XP) and level progression for meaningful reading activity (e.g., pages/minutes logged in sessions, reading streaks, finishing books and sagas, saving quotes/notes) so long books are rewarded fairly alongside shorter reads.
   - Keep mechanics strictly positive and motivating—no punitive level loss or stressful dark patterns.
2. **Deterministic, Data-Derived Engine:**
   - Compute progression primarily from existing Local-First records (`books`, `readingLogs`, series, and annotations) so levels and achievements remain 100% consistent after editing history or importing `.ZIP`/JSON backups.
3. **Settings Governance & Reduced-Motion Compliance (Rule 11):**
   - Expose an explicit opt-in/visibility toggle in `/settings` so users who prefer a pure, distraction-free tracker can hide gamification elements completely.
   - Honor `reducedMotion` across all XP progress bars, rank badges, and milestone celebration toasts.

---

## Open Design Questions (For `/grill-me`)

- XP formula weights (pages vs. minutes vs. book completions vs. streaks vs. annotations).
- Level curve, literary rank names/tiers, and achievement/badge catalog.
- Placement across Dashboard (`/`), Analytics (`/stats`), and optional shareable profile/rank card.
