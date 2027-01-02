# Task 32.4 — `SagaDetailModal` Editorial Redesign, Large Volume Cards & Organize Mode

## Objective

Completely redesign `SagaDetailModalComponent` into a spacious `max-w-5xl` editorial showcase matching `BookDetailModal`'s craft: atmospheric `--book-tint` hero with fanned covers and direct Continue CTA, segmented per-volume progress bar (with Feline yarn-ball + subtle hero ears + paw seals), large-cover 2-column volume cards, integrated ghost missing-volume cards, and a clean toggleable **"Organize"** mode that keeps `Vol. #` inputs and `Unlink` buttons hidden during normal browsing.

---

## Target Files

- `src/app/features/series/components/saga-detail-modal/saga-detail-modal.ts`
- `src/app/features/series/components/saga-detail-modal/saga-detail-modal.html`
- `src/app/features/series/components/saga-detail-modal/saga-detail-modal.spec.ts`
- `src/app/features/series/pages/series-page/series-page.html` (wire `(continueBook)` if hero CTA launches reading log / reader)
- `src/app/features/series/pages/series-page/series-page.ts`
- `src/app/features/books/pages/books-page/books-page.html` (check if `SagaDetailModal` is also mounted there or via deep-link)

---

## Implementation Requirements

1. **Modal Shell & Accessibility (`max-w-5xl`):**
   - Upgrade panel container from `max-w-3xl` to `max-w-5xl` with `max-h-[92dvh]`, smooth scroll containment, `UiStateService.acquireScrollLock()`, Escape handling, and zero `backdrop-blur` GPU bloat on inner cards.
   - Keep `closeButton` focus management and WCAG 2.1 AA contrast & `>= 44×44px` hit targets down to `320px`.
2. **Atmospheric Editorial Hero:**
   - Top hero section tinted with `--book-tint` from the saga's primary cover (via `CoverColorService`, gated on `AppPreferencesService.adaptiveCoverTint()`).
   - When `ThemeService.themePack() === 'feline'`, render the subtle top-edge `feline-hero-ears` accent (matching `CurrentlyReadingHero`) and warm wooden shelf ledge under the hero covers.
   - **Left:** Fanned cover stack (up to 3–4 covers, `isolate` stacking context, `ResolveCoverPipe`, graceful placeholder if no covers).
   - **Right:**
     - `font-editorial` saga title (`text-xl sm:text-2xl`), publication status & discontinued badges, and clickable author chips (`onAuthorClick`).
     - Utility action bar (Share, Lookup `Sparkles`, Edit Metadata `Pencil`, Close `X`) cleanly aligned with `min-h-[44px]` targets and symmetric wrapping on mobile.
     - **Primary Hero CTA:** if `saga().nextBookToRead` exists, show a prominent accent button (`Continue reading · Vol. X` / `Start saga · Vol. X`) that emits `continueBook` (or opens the book / reading log); if completed, show the emerald completion badge (with feline paw micro-SVG in `feline`).
3. **KPI Strip, Segmented Progress & Collapsible Descriptions:**
   - Clean 4-column (`grid-cols-2 sm:grid-cols-4`) `tabular-nums` KPI strip (Volumes, Pages, Reading Time, Avg Rating).
   - `<app-saga-segmented-progress size="md" [slots]="saga().timelineSlots" [progressPercent]="saga().progressPercent" [isFeline]="isFeline()" />` with `X/Y volumes · Z%` and missing-volumes summary.
   - Editorial Synopsis (`metadata.description`) and Personal Notes (`metadata.notes`) rendered cleanly below (collapsible if long, preserving `data-testid="saga-editorial-description"`).
   - Keep existing Discontinued/Resume banner, External Saga Metadata Lookup panel, and Collapsible Metadata Editor working seamlessly with all existing `data-testid` hooks intact.
4. **Large-Cover Volume Showcase (`grid-cols-1 md:grid-cols-2`) + "Organize" Toggle:**
   - Section header displays timeline title, linked count, and a clean **"Organize" / "Done"** (`data-testid="saga-organize-toggle-btn"`) button (`signal<boolean>(false)` by default).
   - **Owned Volume Card (View Mode — default):**
     - Whole card is interactive (opens `BookDetailModal` via `openBook.emit(book.id)`); remove the redundant `"View details"` button.
     - **Large `aspect-[2/3]` cover:** `w-20 h-[120px]` on mobile, `sm:w-24 sm:h-36` on desktop (`isolate`, `ResolveCoverPipe`, `loading="lazy" decoding="async"`), with crisp `Vol. X` pill on bottom-left and feline paw seal (or emerald check) when `status === 'completed'`.
     - **Right content column (`min-w-0 flex-1`):**
       - Editorial title (`line-clamp-2`, full readability).
       - Status badge + Star rating (`★ 8.5/10` if rated) + eBook pill if `book.ebook` is attached.
       - Per-book mini progress bar + `currentPage / totalPages p. (X%)` (`tabular-nums`).
   - **Organize Mode (`isOrganizeMode() === true`):**
     - Reveals a clean bottom control strip on each owned volume card with:
       - Accessible labeled `<input type="number" min="1">` (`id="vol-input-{{ book.id }}"`, `name="volInput-{{ book.id }}"`) to edit `volumeNumber` on blur/Enter.
       - Full-touch-target `Unlink` button (`min-h-[44px]`).
   - **Ghost Missing-Volume Card:**
     - Same card height & `aspect-[2/3]` dashed silhouette slot (`+ Vol. X`) integrated right into the 2-column grid, with a clean `min-h-[44px]` `"Add volume X"` button.
5. **Polished Secondary Panels:**
   - In "Link existing standalone books", add a `w-9 h-[52px]` cover thumbnail (`ResolveCoverPipe` + fallback icon) to each candidate row for instant visual recognition.
   - Keep "Discontinue saga" neatly at the bottom with all existing `data-testid` attributes preserved.
6. **Tests:**
   - Update and expand `saga-detail-modal.spec.ts` covering:
     - `max-w-5xl` hero, fanned covers, hero Continue CTA, and KPIs.
     - Large volume cards opening book details on click without redundant `"View details"` button.
     - `"Organize"` mode toggle hiding/revealing `Vol. #` inputs and `Unlink` buttons.
     - Ghost missing-volume cards emitting `addMissingVolume`.
     - Feline motifs (`feline-hero-ears`, yarn-ball segmented progress, paw completion seal) active only under `feline`.
     - Existing lookup, metadata edit, bulk linker, discontinue/resume, and share flows remaining green.

---

## Acceptance Criteria

- `SagaDetailModal` renders as a spacious `max-w-5xl` editorial showcase on desktop and a clean zero-overflow sheet down to `320px` on mobile.
- Volume covers are large (`80×120px` mobile / `96×144px` desktop) in a 2-column desktop grid, with `Vol. #` inputs and `Unlink` hidden until `"Organize"` is toggled.
- All existing saga detail functionality (metadata edit, external lookup, share, bulk linker, discontinue/resume) works identically with zero regressions.
- `npm run test:file -- src/app/features/series/components/saga-detail-modal/saga-detail-modal.spec.ts` and `npm run verify:fast:quiet` pass.
