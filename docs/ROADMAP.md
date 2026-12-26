# Pawlum Product & Architecture Roadmap (Phases 34–37)

> **Single Source of Truth for Upcoming Milestones:** This document captures the strategic product vision and sequencing for **upcoming Open-Source Local-First web phases only**. Detailed ideas, open questions, and atomic task specifications live inside each phase folder under `docs/tasks/`. Completed phases are pruned from this roadmap upon completion and archived in [`docs/TASKS.md`](TASKS.md).
>
> **Pre-Phase Protocol:** Before implementing planned or draft-concept phases (`Phases 34–37`), run a focused `/grill-me` alignment pass with the user to finalize design details and priorities. If a phase's scope or complexity warrants splitting into cohesive sub-phases (`XXA`/`XXB`, ~2–4 atomic tasks each under `docs/tasks/phase-XX/`), do so autonomously without asking to optimize reasoning quality, isolation, and token efficiency.

---

## 1. Strategic Sequencing

```mermaid
flowchart LR
  P34["Phase 34: Extended eBook Formats & Local Converter"]
  P34 --> P35["Phase 35: In-Progress Operation Notifications"]
  P35 --> P36["Phase 36: Reading Companion (Local Entity Graph)"]
  P36 --> P37["Phase 37: Reading Gamification & Feline Evolution"]
```

---

## 2. Upcoming Major Feature Phases (Phases 34–37)

### [Phase 34A & 34B: Extended eBook Formats, Native PDF Reader & Local Format Converter](tasks/phase-34/phase-34a-extended-formats-and-pdf-reader/index.md)

- **Status:** Planned (`v3.6.0` shared release — split into [Phase 34A](tasks/phase-34/phase-34a-extended-formats-and-pdf-reader/index.md) and [Phase 34B](tasks/phase-34/phase-34b-local-format-converter/index.md))
- **Summary:** Expand supported DRM-free eBook formats (`.PDF`, `.TXT`, `.MD`, `.HTML`/`.HTM`, `.KF8`/`.AZW`; `.CBR` excluded), integrate a lazy native `pdfjs-dist` viewer inside `/reader/:id` with zoom/outline/search/theme filters, and ship a lazy Web Worker local format converter for reliable pairs (`TXT`/`MD`/`HTML`/`FB2`/`EPUB`/`MOBI`/`AZW3`/`KF8`/`AZW` ↔ `EPUB`/`HTML`/`MD`/`TXT`/`PDF` and `CBZ` → `PDF`; `PDF → EPUB` intentionally excluded) accessible in `BookDetailModal` and `/settings?tab=data`.

### [Phase 35: In-Progress Operation Notifications & Background Task Center](tasks/phase-35-in-progress-operation-notifications/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Non-blocking, accessible status and progress notifications for long-running Local-First operations (bulk imports, `.ZIP` backups/restores, local folder sync snapshots, audiobook processing, and format conversions) with cancellability, error/retry actions, and `reducedMotion` compliance.

### [Phase 36: Reading Companion — Character, Place & Entity Relationship Graph](tasks/phase-36-reading-companion-entity-graph/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Interactive Local-First **"Reading Companion"** mapping relationships between characters, places, and key proper nouns per book/saga with spoiler-safe progress filtering, `.ZIP` portability, and unified presentation via the user's active **Reading Familiar** (default: orange cat from Phase 30B, with a neutral icon fallback when the Familiar is disabled).

### [Phase 37: Reading Gamification — XP, Levels, Literary Ranks, Feline Evolution & Companions](tasks/phase-37-reading-gamification-xp-and-levels/index.md)

- **Status:** Future Roadmap Concept (Deferred)
- **Summary:** Opt-in, data-derived reading progression system (XP, levels, literary ranks, evolutionary feline streak/goal progression from newborn kitten to feline sage, and unlockable Reading Companions such as a Dog or cat variants) rewarding real reading habits without punitive mechanics, governed via `/settings` and `reducedMotion`.

---

## 3. Future Cross-Cutting Enhancements (To Be Specified Later)

- **Extensible Theme Pack & Collectible Familiar Ecosystem (Future Free + Subscription Tiers):** Builds directly on Phase 30A's `THEME_PACK_REGISTRY` (`tier: 'free' | 'pro'`) and Phase 30B's `FamiliarSpeciesId` contract to support lazy-loaded premium atmosphere themes and collectible companions without altering component DOM structure.
- **Opt-In Cloud / AI Recommendations (Future Subscription Tier):** Extends the Phase 29B `ExploreRecommendationsProvider` contract with optional semantic/AI recommendations and server-curated country bestseller lists while keeping Pawlum Core 100% Local-First and private.
