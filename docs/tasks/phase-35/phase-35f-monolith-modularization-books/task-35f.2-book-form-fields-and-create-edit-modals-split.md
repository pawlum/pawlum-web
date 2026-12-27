# Task 35F.2 — Decompose `BookFormFields`, `BookCreateModal`, `BookEditModal` & `book-form.utils.ts`

## Objective

Decompose the entire book creation/editing stack — `BookFormFieldsComponent` (`425` TS / `861` HTML), `BookCreateModalComponent` (`453` TS), `BookEditModalComponent` (`556` TS), and `book-form.utils.ts` (`742` TS) — into focused tab subcomponents, shared modal form helpers, and pure utilities (`<= 400` lines TS, `<= 350` lines per tab HTML).

---

## Target Files & Exact Decomposition Plan

| #   | Current File (Lines)                                             | Extracted Module(s)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |                                                           Target Lines |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------: |
| 1   | `book-form-fields/book-form-fields.ts` (`425`) & `.html` (`861`) | Split into 3 tab subcomponents under `book-form-fields/tabs/`: `book-form-about-tab.{ts,html}` (title, author, cover picker, status/discard reason, rating, progress, synopsis, notes), `book-form-publishing-tab.{ts,html}` (ISBN, publisher, year, language, translators, ASIN, formats, pages, series/volume selector, genres), `book-form-advanced-tab.{ts,html}` (literary category, ownership status, purchase price/currency/date, custom shelves, dates, loan) + slim `book-form-fields.{ts,html}` tab shell with per-tab error badge counts | Host `<= 250` TS / `<= 160` HTML; each tab `<= 180` TS / `<= 320` HTML |
| 2   | `book-form.utils.ts` (`742`)                                     | Split into `book-form-validation.utils.ts` (form validation, tab error counting, ISBN/year/price/page bounds), `book-form-format.utils.ts` (`translateBookFormat`, `canonicalizeBookFormat`, `formatBookFormatsLabel`, currency/ownership helpers), and `book-form-payload.utils.ts` (draft factory, `Book` ↔ form draft mapping) — keep `book-form.utils.ts` as clean re-export facade (`<= 120` lines)                                                                                                                                             |                                                    Each `<= 280` lines |
| 3   | `book-create-modal/book-create-modal.ts` (`453`)                 | Extract shared `book-modal-enrichment.utils.ts` (metadata lookup apply/merge, eBook drop/import prefill, cover optimization handoff) used by BOTH `BookCreateModal` and `BookEditModal`                                                                                                                                                                                                                                                                                                                                                              |                                                    `<= 330` / `<= 220` |
| 4   | `book-edit-modal/book-edit-modal.ts` (`556`)                     | Reuse `book-modal-enrichment.utils.ts` + extract `book-edit-diff.utils.ts` (change detection, reread history sync, eBook/audiobook attach state coordination)                                                                                                                                                                                                                                                                                                                                                                                        |                                                    `<= 350` / `<= 220` |

---

## Implementation Notes

- Preserve every `<input>`/`<select>`/`<textarea>` `id` and `name` (zero DevTools autofill warnings!), `shouldAutofocusTextInput()` on mobile, accessible `role="tablist"` / `aria-controls` / per-tab error badges, and `data-testid` attributes.
- Re-export all existing symbols from `book-form.utils.ts` so zero external imports break.

---

## Verification

- Verify all 4 target `.ts` files, all new `.ts` files `<= 400` lines, and all `.html` files `<= 350` lines.
- Run `book-form*.spec.ts`, `book-create-modal.spec.ts`, `book-edit-modal.spec.ts` + `npm run verify:quiet`.
- Run Playwright E2E `phase-30e-metadata-spending-and-ereader-import.spec.ts` and `phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`.
