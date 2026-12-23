# Phase 30C: 3-Tab Book Metadata Sheet, Ownership Spending Analytics & Local eReader Import

- **Status:** Future Roadmap Concept (Pending `/grill-me` after Phase 30B)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Goal:** Reorganize book creation/editing into a clean 3-tab metadata sheet, add personal book ownership & purchase spending insights inside `/stats`, and introduce 100% client-side reading progress & highlights import from local KOReader and Kobo files.

---

## Planned Workstreams

1. **3-Tab Book Metadata Sheet:**
   - Restructure `BookCreateModal` and `BookEditModal` cleanly into 3 semantic tabs:
     - **About:** title, author, format, pages, chapters, cover, synopsis, genres, tags.
     - **Publishing:** publisher, publication year, series/volume, language, translators, ISBN-10/13, ASIN.
     - **Advanced:** fiction/non-fiction classification, custom shelves, ownership status (`owned` / `borrowed` / `wishlist` / `unowned`), optional purchase price & currency, lending metadata.
   - Extend `Book` domain model & Zod schemas with backward-compatible optional fields and full `.ZIP`/JSON/CSV portability.
2. **Ownership & Book Purchase Spending Analytics (`/stats`):**
   - Track owned vs. unowned/borrowed books and optional purchase price/currency.
   - Add a dedicated **Ownership & Reading Spend** Bento widget in `/stats` (annual & all-time reading spend chart grouped by currency, average cost per book/page, registered in `ANALYTICS_WIDGET_REGISTRY`).
3. **Local eReader Import (KOReader / Kobo — 100% Client-Side):**
   - Import reading progress, highlights, and notes directly from local **KOReader** (`.sdr` metadata Lua/JSON sidecars) or **Kobo** (`KoboReader.sqlite` via lazy WebAssembly/client-side parser or exported highlights) into `ReadingAnnotationsService` and `BooksService`.
   - Include dry-run preview, fuzzy title/ISBN book matching, duplicate highlight protection, and zero server uploads (`offlineMode`-safe).
