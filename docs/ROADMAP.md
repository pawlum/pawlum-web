# Pawlum Product & Architecture Roadmap (Phases 29–36)

> **Single Source of Truth for Upcoming Milestones:** This document captures the strategic product vision and sequencing for **upcoming Open-Source Local-First web phases only**. Detailed ideas, open questions, and atomic task specifications live inside each phase folder under `docs/tasks/`. Completed phases are pruned from this roadmap upon completion and archived in [`docs/TASKS.md`](TASKS.md).
>
> **Pre-Phase Protocol:** Before implementing planned or draft-concept phases (`Phases 30–36`), run a focused `/grill-me` alignment pass with the user to finalize design details and priorities.

---

## 1. Strategic Sequencing

```mermaid
flowchart LR
  P29A["Phase 29A: UI Fixes, Dock Undo & Share Polish"]
  P29B["Phase 29B: /explore Hub, Free Search & Recommendations"]
  P30["Phase 30: UI Evolution, 3-Tab Metadata & eReader Import"]
  P29A --> P29B
  P29B --> P30
  P30 --> P31["Phase 31: Local Folder Sync (File System Access)"]
  P31 --> P32["Phase 32: Saga Visual Showcase Overhaul"]
  P32 --> P33["Phase 33: Audiobook Engine & Background Player"]
  P33 --> P34["Phase 34: Extended eBook Formats & Local Converter"]
  P34 --> P35["Phase 35: Reading Companion (Local Entity Graph)"]
  P35 --> P36["Phase 36: Reading Gamification (Opt-in Local XP)"]
```

---

## 2. Upcoming Major Feature Phases (Phases 29–36)

### [Phase 29A: Local eBook Manager Fix, Mobile Dock Flanking Undo/Redo, MIME-Aware Sharing & Share Modal Symmetry](tasks/phase-29/phase-29a-ui-fixes-dock-undo-and-share-polish/index.md)

- **Status:** Planned (Next Up — Zero-Ambiguity Specs Ready)
- **Summary:** Fix `/settings` Local eBook Files Manager row readability with direct `/books?bookId=` links, relocate mobile Undo/Redo to symmetrical left/right dock flanks (`>= 360px` + `320px` fallback), resolve Web Share API MIME allowlist errors for `.json` snapshots & local eBooks (with Copy JSON & Download promotion), and unify full-width symmetric button bars across all 3 share modals.

### [Phase 29B: Explore & Discovery Hub (`/explore`), Free Book/Author Search, Daily Trending/New Releases & Local Taste Recommendations](tasks/phase-29/phase-29b-explore-discovery-and-local-recommendations/index.md)

- **Status:** Planned (Zero-Ambiguity Specs Ready)
- **Summary:** Dedicated `/explore` discovery section (replacing `/settings` in the mobile dock bar while moving `/settings` to the overflow popover) with free book & author search, read-only metadata preview + 1-click library addition, configurable daily-cached New Releases and Top 10 → Top 50 Trending lists, local reader-taste **"For You"** recommendations built behind an extensible `ExploreRecommendationsProvider` contract (ready for future opt-in AI/cloud recommendations), full `/settings` governance, and offline cached-data resilience.

### [Phase 30: UI Evolution, 3-Tab Metadata Sheet, Ownership Spending & Local eReader Import](tasks/phase-30-ui-evolution-metadata-sheet-ereader-import/index.md)

- **Status:** Future Roadmap Concept
- **Summary:** Refined modern minimalist Light/Dark/AMOLED identity, structured 3-tab book metadata sheet (_About / Publishing / Advanced_), book ownership & spending analytics, and 100% local KOReader/Kobo progress & highlights import.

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
- **Summary:** Interactive Local-First **"Reading Companion"** mapping relationships between characters, places, and key proper nouns per book/saga with spoiler-safe progress filtering and `.ZIP` portability.

### [Phase 36: Reading Gamification — XP, Levels, Literary Ranks & Milestones](tasks/phase-36-reading-gamification-xp-and-levels/index.md)

- **Status:** Future Roadmap Concept (Deferred)
- **Summary:** Opt-in, data-derived reading progression system (XP, levels, literary ranks, and milestones) rewarding real reading habits without punitive mechanics, governed via `/settings` and `reducedMotion`.

---

## 3. Future Cross-Cutting Enhancements (To Be Specified Later)

- **In-Progress Operation Notifications:** Non-blocking status/progress notifications for long-running operations (such as bulk imports, `.ZIP` backups/restores, or format conversions). Detailed behavior, UX, and architecture will be documented in a later phase.
- **Opt-In Cloud / AI Recommendations (Future Subscription Tier):** Extends the Phase 29B `ExploreRecommendationsProvider` contract with optional semantic/AI recommendations and server-curated country bestseller lists while keeping Pawlum Core 100% Local-First and private.
