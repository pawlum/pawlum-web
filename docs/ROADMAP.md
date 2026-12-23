# Pawlum Product & Architecture Roadmap (Phases 30–36)

> **Single Source of Truth for Upcoming Milestones:** This document captures the strategic product vision and sequencing for **upcoming Open-Source Local-First web phases only**. Detailed ideas, open questions, and atomic task specifications live inside each phase folder under `docs/tasks/`. Completed phases are pruned from this roadmap upon completion and archived in [`docs/TASKS.md`](TASKS.md).
>
> **Pre-Phase Protocol:** Before implementing planned or draft-concept phases (`Phases 30–36`), run a focused `/grill-me` alignment pass with the user to finalize design details and priorities.

---

## 1. Strategic Sequencing

```mermaid
flowchart LR
  P30C["Phase 30C: Theme Defaults, Streak Modal & Symmetry (v3.5.0)"]
  P30C --> P30D["Phase 30D: Activity, Familiar, Shelf & Saga Covers (v3.5.0)"]
  P30D --> P30E["Phase 30E: 3-Tab Metadata, Spend & eReader Import"]
  P30E --> P31["Phase 31: Local Folder Sync (File System Access)"]
  P31 --> P32["Phase 32: Saga Visual Showcase Overhaul"]
  P32 --> P33["Phase 33: Audiobook Engine & Background Player"]
  P33 --> P34["Phase 34: Extended eBook Formats & Local Converter"]
  P34 --> P35["Phase 35: Reading Companion (Local Entity Graph)"]
  P35 --> P36["Phase 36: Reading Gamification & Feline Evolution"]
```

---

## 2. Upcoming Major Feature Phases (Phases 30–36)

### [Phase 30C: Theme Defaults, Brand Lock, Shell & Header Streak Modal, and Cross-Page Symmetry](tasks/phase-30/phase-30c-theme-defaults-brand-header-streak-and-symmetry/index.md)

- **Status:** Planned (`v3.5.0` shared release)
- **Summary:** Makes `feline` the default Theme Pack with universal Reading Familiar visibility and permanent full-color Pawlum emblem, deduplicates desktop dock/header controls, upgrades the TopHeader streak pill into an interactive progressive-flame modal (rebalancing Dashboard Bento), and enforces full-width UI symmetry across `320px–1280px` (including Pixel 10 `412px` and `750px`).

### [Phase 30D: Compact Interactive Activity, Draggable Familiar, Cozy Discovery Shelf, History Links & Explore Saga Covers](tasks/phase-30/phase-30d-activity-familiar-shelf-history-and-saga-covers/index.md)

- **Status:** Planned (`v3.5.0` shared release)
- **Summary:** Shrinks and makes the Dashboard 30-day grid clickable with a compact day-detail modal, brings feline paw cells to the `/stats` 365-day heatmap, makes the Reading Familiar freely draggable with legible active-book display, upgrades the Discovery Shelf to a single-row scrollbar-free strip with cozy ambiance, adds clickable book links to full session history, and resolves Volume 1 cover fallbacks for `/explore` recommended sagas.

### [Phase 30E: 3-Tab Book Metadata Sheet, Ownership Spending Analytics & Local eReader Import](tasks/phase-30/phase-30e-metadata-sheet-ownership-spending-and-ereader-import/index.md)

- **Status:** Future Roadmap Concept (Pending `/grill-me` after Phase 30D)
- **Summary:** Structured 3-tab book metadata sheet (_About / Publishing / Advanced_), book ownership & annual/all-time purchase spending analytics in `/stats`, and 100% client-side KOReader/Kobo progress & highlights import.

### [Phase 31: Local Folder Auto-Backup Sync (File System Access API)](tasks/phase-31-local-folder-sync/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Zero-cloud, 100% Local-First 1-click or periodic `.ZIP` backup synchronization directly into a user-selected local folder (e.g., Dropbox/Nextcloud/Syncthing/Google Drive Desktop) via `window.showDirectoryPicker()`, with graceful download fallback on unsupported browsers.

### [Phase 32: Saga Visual Showcase & Detail Modal Overhaul](tasks/phase-32-saga-visual-showcase-overhaul/index.md)

- **Status:** Future Roadmap Concept (Deferred by user)
- **Summary:** Visual redesign of the `/series` gallery page and `SagaDetailModal` elevating cover presentation, chronological volume storytelling, progress clarity, and spatial ergonomics.

### [Phase 33: Audiobook Engine, Smart Background Player & Media Session Controls](tasks/phase-33-audiobook-engine-and-background-player/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Multi-format local audiobook storage (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) in IndexedDB, persistent mini-player & full-screen `/listen/:id` player, lock-screen / OS notification controls via `Media Session API`, sleep timer, automatic session logging, and optional eBook-to-Audiobook progress sync.

### [Phase 34: Extended eBook Formats & Local Client-Side Format Converter](tasks/phase-34-extended-ebook-formats-and-converter/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Expand supported DRM-free eBook formats (`.PDF`, `.TXT`, `.MD`, `.HTML`, `.KF8`/`.AZW`, evaluating `.CBR`) plus a lazy Web Worker client-side format converter for viable format pairs (including reflowable/comic $\to$ `.PDF`).

### [Phase 35: Reading Companion — Character, Place & Entity Relationship Graph](tasks/phase-35-reading-companion-entity-graph/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Interactive Local-First **"Reading Companion"** mapping relationships between characters, places, and key proper nouns per book/saga with spoiler-safe progress filtering, `.ZIP` portability, and unified presentation via the user's active **Reading Familiar** (default: orange cat from Phase 30B, with a neutral icon fallback when the Familiar is disabled).

### [Phase 36: Reading Gamification — XP, Levels, Literary Ranks, Feline Evolution & Companions](tasks/phase-36-reading-gamification-xp-and-levels/index.md)

- **Status:** Future Roadmap Concept (Deferred)
- **Summary:** Opt-in, data-derived reading progression system (XP, levels, literary ranks, evolutionary feline streak/goal progression from newborn kitten to feline sage, and unlockable Reading Companions such as a Dog or cat variants) rewarding real reading habits without punitive mechanics, governed via `/settings` and `reducedMotion`.

---

## 3. Future Cross-Cutting Enhancements (To Be Specified Later)

- **Extensible Theme Pack & Collectible Familiar Ecosystem (Future Free + Subscription Tiers):** Builds directly on Phase 30A's `THEME_PACK_REGISTRY` (`tier: 'free' | 'pro'`) and Phase 30B's `FamiliarSpeciesId` contract to support lazy-loaded premium atmosphere themes and collectible companions without altering component DOM structure.
- **In-Progress Operation Notifications:** Non-blocking status/progress notifications for long-running operations (such as bulk imports, `.ZIP` backups/restores, or format conversions). Detailed behavior, UX, and architecture will be documented in a later phase.
- **Opt-In Cloud / AI Recommendations (Future Subscription Tier):** Extends the Phase 29B `ExploreRecommendationsProvider` contract with optional semantic/AI recommendations and server-curated country bestseller lists while keeping Pawlum Core 100% Local-First and private.
