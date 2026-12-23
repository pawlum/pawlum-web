# Task 30E.2: 3-Tab Book Metadata Sheet (`About / Publishing / Advanced`) & `BookDetailModal` Display

## Objective

Reorganize `BookFormFieldsComponent` (shared by `BookCreateModal` and `BookEditModal`) into an ergonomic, accessible 3-tab metadata sheet (**About**, **Publishing**, **Advanced**) exposing all new optional metadata fields cleanly, and surface populated edition/ownership/purchase details in `BookDetailModalComponent`.

---

## Target Files & Line Pointers

- `src/app/features/books/utils/book-form.utils.ts` (`L30-L513`) — Add form controls (`language`, `asin`, `literaryCategory`, `ownershipStatus`, `purchasePrice`, `purchaseCurrency`, `purchaseDate`), validators (non-negative price, currency pattern, `purchaseDate` max year), `patchBookToForm()`, and `buildBookPayloadFromForm()`.
- `src/app/features/books/components/form/book-form-fields/book-form-fields.{ts,html}` (`L57-L228`) — Introduce `activeTab = signal<'about' | 'publishing' | 'advanced'>('about')`, `selectedTranslators = model<string[]>([])`, accessible 3-tab navigation bar with error-dot badges per tab, and clean field grouping across the 3 panels.
- `src/app/features/books/components/modals/book-create-modal/` & `book-edit-modal/` — Wire `selectedTranslators`, initialize `purchaseCurrency` from `AppPreferencesService.preferences().defaultPurchaseCurrency`, and jump to the first invalid tab on failed submit.
- `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}` (`L18-L350+`) — Display `literaryCategory`, `ownershipStatus`, formatted `purchasePrice` + `purchaseCurrency` (+ `purchaseDate`), `language`, `translators`, and `asin` cleanly when present.
- `src/app/core/i18n/domains/books/` (`es` & `en`) — Add bilingual labels for the 3 tabs (`Acerca` / `Edición` / `Avanzado` and `About` / `Publishing` / `Advanced`), ownership statuses, literary categories, translators, ASIN, purchase price/currency/date, and detail badges.

---

## Implementation Requirements

1. **3-Tab Architecture (`BookFormFieldsComponent`):**
   - Keep `<app-book-metadata-lookup>` accessible at the top of the sheet (outside or pinned above the tab strip) so ISBN scan / title search works immediately on open.
   - **Tab Bar:** Symmetric `grid grid-cols-3` segmented tablist (`role="tablist"`, `aria-selected`, `aria-controls`, `min-h-[44px]` touch targets, zero horizontal overflow down to `320px`). Show a subtle rose error indicator dot on any tab containing invalid touched/submitted controls.
   - **Tab 1 — About (`about`):** Cover Picker, Title, Author, Status (+ discard reason presets), Multi-format pills, `totalPages` / `currentPage`, `totalChapters` / `currentChapter`, Synopsis, Genres (`TagChipsInputComponent`), Rating, `startDate` / `endDate`, Notes.
   - **Tab 2 — Publishing (`publishing`):** Publisher, Publication Year, Series toggle + name + quick-picks + volume number, Language, Translators (`TagChipsInputComponent` reusing existing chip UX), ISBN (+ inline lookup button), ASIN.
   - **Tab 3 — Advanced (`advanced`):** Literary Category (`Fiction` / `Non-Fiction` / `Unspecified` segmented buttons), Custom Shelves (`TagChipsInputComponent`), Ownership Status (`owned` / `borrowed` / `wishlist` / `unowned` via `<app-ui-select>` or symmetric pills), Purchase Block (Price numeric input `step="0.01"`, Currency `<app-ui-select>` defaulting to `appPreferences.defaultPurchaseCurrency()`, Purchase Date `<input type="date">`), Lending Tracker (`loanEnabled`, borrower, lentDate, notes).
   - Every `<input>`, `<select>`, and `<textarea>` MUST declare explicit `id` and `name` (Anti-Regression Guardrail §6).
   - Honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` on tab transitions.
2. **Invalid Tab Auto-Focus on Submit:**
   - Expose a helper method `focusFirstInvalidTab()` on `BookFormFieldsComponent` called by `BookCreateModal` / `BookEditModal` when `form.invalid` on submit, switching `activeTab` to the tab owning the first invalid control.
3. **`BookDetailModalComponent` Integration:**
   - Render compact, non-cluttering badges/rows only when fields are populated (zero empty placeholders).
   - Format `purchasePrice` + `purchaseCurrency` via a memoized helper in `src/app/core/utils/date-formatter.ts` or dedicated currency formatter (never calling `new Intl.NumberFormat` inline inside templates).
4. **Tests:**
   - `book-form.utils.spec.ts`: creation, patching, validation (`purchasePrice < 0`, `purchaseDate` future bound), and payload building for all new fields.
   - `book-form-fields.spec.ts`: tab switching (`about` → `publishing` → `advanced`), error badge detection on hidden tabs, `focusFirstInvalidTab()`, and translator chips.
   - `book-detail-modal.spec.ts`: renders ownership, price/currency, translators, language, ASIN, and literary category when present; hides them cleanly when absent.

---

## Acceptance Criteria

- `BookCreateModal` and `BookEditModal` both render the 3-tab sheet cleanly across `320px–1280px` with zero horizontal overflow.
- Existing create/edit flows (title, author, pages, status, series, cover, shelves, loan) remain 100% intact.
- Populated new metadata fields display cleanly in `BookDetailModal`.
- `npm run test:file` on affected specs and `npm run verify:fast:quiet` pass.
