# Phase 36: Reading Companion (_Codex_ / _Atlas_) — Character, Place & Entity Relationship Graph

- **Status:** Future Roadmap Concept (Pending `/grill-me`)
- **Primary Goal:** Design and implement the **Open-Source Local-First foundation (Tier 1)** of Pawlum's **"Reading Companion"** (naming candidates: _Codex / Códice_, _Atlas / Story Atlas_, _Lorebook_, _Chronicle_, _Oracle_)—inspired by the open-source Android eBook reader **Liseur**—mapping relationships between characters (people), places (cities/locations), factions, and key proper nouns in a book or saga.
- **Architectural Forward-Compatibility:** Phase 36 remains 100% Local-First and account-free, while designing clean entity/relationship schemas (with chapter/progress anchors and alias support) so optional future on-device or external AI/NER pipelines can plug in later without breaking migrations.

---

## Reference Inspiration & Captured Ideas

- **Reference:** Open-source Android eBook reader **Liseur** (_"Compañero"_ / _"Companion"_ feature), which organizes and visualizes relationships between people, cities/places, and proper nouns encountered while reading.

### Proposed Capabilities & Enhancements to Explore

1. **Structured Entity & Relationship Model:**
   - Track categorized entities per book (and optionally linked across an entire saga): **Characters (People)**, **Places (Cities/Locations)**, **Organizations/Factions**, and **Key Proper Nouns / Concepts**.
   - Define typed, directional or bidirectional relationships between entities (e.g., _ally of_, _located in_, _sibling of_, _rival of_) with brief notes and first-appearance location (chapter/page/CFI).
2. **Interactive Relationship Graph & Glossary View:**
   - Visual relationship diagram/schema alongside a searchable, filterable glossary list accessible from both **Book Detail** and the integrated **eBook Reader (`/reader/:id`)**.
   - Mobile-first touch ergonomics (`320px+`) and full keyboard/a11y navigation.
3. **Spoiler-Safe Progress Filtering:**
   - Filter entities and relationships based on the reader's current page/chapter progress so revisiting the Companion mid-book never spoils later plot twists.
4. **Local-First Creation & Assisted Extraction:**
   - Fast manual creation/editing for physical, audio, and digital books, plus optional local/on-device entity extraction or assisted suggestions from attached eBooks or saved notes (strictly respecting `offlineMode` and Local-First privacy).
5. **Unified Reading Familiar Presentation (Building on Phase 30B):**
   - Instead of introducing a cold generic robot/sparkle icon, the user's active **Reading Familiar** (default: the discreet orange cat introduced in Phase 30B, or any future companion unlocked in Phase 37) serves as the friendly visual face & 1-click entry point for each book's Companion analysis, entity summaries, and spoiler-safe recaps.
   - When the user hides the Familiar in `/settings` (`readingFamiliarMode === 'hidden'`), fall back cleanly to a minimal editorial book-graph icon so zero functionality is lost.
6. **Full Backup Portability & Settings Governance:**
   - Persist in IndexedDB with Zod validation and full `.ZIP`/JSON backup round-trip support, plus visibility/feature controls in `/settings` (Rule 11).

---

## Open Design Questions (For `/grill-me`)

- Graph rendering approach (lightweight SVG/Canvas force-directed or hierarchical layout with zero heavy dependencies).
- Scope of automatic vs. manual entity extraction (purely local heuristics/NER vs. manual-first with quick reader text selection).
- Saga-wide shared Companion view vs. per-book entity graphs.
