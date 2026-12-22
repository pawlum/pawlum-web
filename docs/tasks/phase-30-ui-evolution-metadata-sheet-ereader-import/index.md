# Phase 30: UI Evolution, 3-Tab Metadata Sheet, Ownership Spending & Local eReader Import

- **Status:** Future Roadmap Concept (Pending `/grill-me` after Phase 28)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Goal:** Elevate the web UI with a distinctive modern minimalist identity (Light, Dark & Pure AMOLED), reorganize book metadata into a clean 3-tab sheet, add ownership/purchase spending insights, and introduce local eReader progress/highlights import.

---

## Planned Workstreams

1. **Bespoke Minimalist UI Polish:** Refine visual hierarchy, editorial typography, and theme polish across **Light**, **Dark**, and **Pure AMOLED** modes while keeping the architecture ready for future custom atmosphere themes.
2. **3-Tab Book Metadata Sheet:** Structure create/edit metadata cleanly into **About** (format, pages, chapters, synopsis, genres), **Publishing** (publisher, year, series, language, translators, ISBN-10/13, ASIN), and **Advanced** (fiction/non-fiction, custom shelves, ownership status).
3. **Ownership & Book Purchase Analytics:** Track owned vs. unowned/borrowed books and optional purchase price/currency to power an annual & all-time reading spend chart inside `/stats`.
4. **Local eReader Import (KOReader / Kobo):** Import reading progress, highlights, and notes directly from local KOReader (`.sdr`/JSON) or Kobo (`KoboReader.sqlite` / exported highlights) files into `ReadingAnnotationsService` and `BooksService`—100% client-side.
