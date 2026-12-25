# Phase 37: Reading Gamification — XP, Levels, Literary Ranks, Feline Evolution & Companions

- **Status:** Future Roadmap Concept (Deferred to Final Phase — Pending `/grill-me`)
- **Primary Goal:** Introduce an engaging, opt-in reading progression system (points/XP, levels, literary ranks, evolutionary feline streak/goal milestones, and unlockable Reading Companions) that encourages consistent reading habits while preserving Pawlum's minimalist, editorial, Local-First identity and serious UI copy.

---

## Captured Ideas & Design Principles

1. **Habit-Driven Progression (XP & Levels):**
   - Award experience points (XP) and level progression for meaningful reading activity (e.g., pages/minutes logged in sessions, reading streaks, finishing books and sagas, saving quotes/notes) so long books are rewarded fairly alongside shorter reads.
   - Keep mechanics strictly positive and motivating—no punitive level loss or stressful dark patterns.
2. **Evolutionary Feline Streak & Goal Progression:**
   - Visually evolve the streak / annual-goal cat companion across real reading milestones—starting as a **newborn kitten** and growing through expressive stages (e.g., _Newborn Kitten → Shelf Explorer → Bookworm Companion → Feline Sage_) as streaks or annual book goals progress.
   - Keep this progression strictly optional and non-intrusive; never clutter core reading views when gamification is turned off.
3. **Collectible & Unlockable Reading Companions (`FamiliarSpeciesId`):**
   - Extend Phase 30B's discreet **Orange Cat Familiar v1** into a selectable companion roster: unlock new companions organically via reading milestones (e.g., **Dog** unlocked at a reading/book milestone, additional cat breeds/coats, Owl, Fox) and optionally surface a dedicated opt-in Companion selector/card (kept strictly out of Phase 30 so the core tracker remains reading-first).
4. **Deterministic, Data-Derived Engine:**
   - Compute progression primarily from existing Local-First records (`books`, `readingLogs`, series, and annotations) so levels, companion unlocks, and feline evolution stages remain 100% consistent after editing history or importing `.ZIP`/JSON backups.
5. **Settings Governance, Serious Copy & Reduced-Motion Compliance (Rule 11):**
   - Keep all standard UI terminology clean and consistent across themes (never replace metric headings with childish gimmicks like "meow-metrics" or "garrapuntos").
   - Expose an explicit opt-in/visibility toggle in `/settings` so users who prefer a pure, distraction-free tracker can hide gamification elements completely.
   - Honor `reducedMotion` across all XP progress bars, rank badges, companion animations, and milestone celebration toasts.

---

## Open Design Questions (For `/grill-me`)

- XP formula weights (pages vs. minutes vs. book completions vs. streaks vs. annotations).
- Level curve, literary rank names/tiers, feline evolution thresholds, and companion unlock criteria.
- Placement across Dashboard (`/`), Analytics (`/stats`), dedicated opt-in Companion drawer/panel, and optional shareable profile/rank card.
