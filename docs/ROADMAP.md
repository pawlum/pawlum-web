# Pawlum Product & Architecture Roadmap (Phases 33–37)

> **Single Source of Truth for Upcoming Milestones:** This document captures the strategic product vision and sequencing for **upcoming Open-Source Local-First web phases only**. Detailed ideas, open questions, and atomic task specifications live inside each phase folder under `docs/tasks/`. Completed phases are pruned from this roadmap upon completion and archived in [`docs/TASKS.md`](TASKS.md).
>
> **Pre-Phase Protocol:** Before implementing planned or draft-concept phases (`Phases 33–37`), run a focused `/grill-me` alignment pass with the user to finalize design details and priorities. If a phase's scope or complexity warrants splitting into cohesive sub-phases (`XXA`/`XXB`, ~2–4 atomic tasks each under `docs/tasks/phase-XX/`), do so autonomously without asking to optimize reasoning quality, isolation, and token efficiency.

---

## 1. Strategic Sequencing

```mermaid
flowchart LR
  P33["Phase 33: Audiobook Engine & Background Player"]
  P33 --> P34["Phase 34: Extended eBook Formats & Local Converter"]
  P34 --> P35["Phase 35: In-Progress Operation Notifications"]
  P35 --> P36["Phase 36: Reading Companion (Local Entity Graph)"]
  P36 --> P37["Phase 37: Reading Gamification & Feline Evolution"]
```

---

## 2. Upcoming Major Feature Phases (Phases 33–37)

### Phase 33: Audiobook Engine, Smart Background Player & Media Session Controls (`v3.6.0`)

- **Status:** Active (`Phase 33A` Ready for Implementation → `Phase 33B` Planned)
- **[Phase 33A: Storage (IndexedDB v10), Metadata Extractor, Attach UI, Portability & Settings](tasks/phase-33/phase-33a-audiobook-storage-metadata-and-portability/index.md)** — Multi-format local audiobook storage (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) in IndexedDB v10, lazy client-side ID3v2/MP4 tag & chapter extraction, attach modal with quota pre-flight & track reordering, opt-in `.ZIP` portability, and `/settings` governance.
- **[Phase 33B: Smart Background Player, Media Session API, Mini-Player, `/listen/:id` & Session Sync](tasks/phase-33/phase-33b-background-player-media-session-and-listen-ui/index.md)** — Persistent floating mini-player & immersive `/listen/:id` view, lock-screen / OS notification controls via `Media Session API`, sleep timer, audio bookmarks, automatic session logging, and optional eBook-to-Audiobook progress sync.

### [Phase 34: Extended eBook Formats & Local Client-Side Format Converter](tasks/phase-34-extended-ebook-formats-and-converter/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Expand supported DRM-free eBook formats (`.PDF`, `.TXT`, `.MD`, `.HTML`, `.KF8`/`.AZW`, evaluating `.CBR`) plus a lazy Web Worker client-side format converter for viable format pairs (including reflowable/comic $\to$ `.PDF`).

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
