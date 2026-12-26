# Task 35C.2 — Migrate the 4 Large Modals to Edge-Anchored Side Drawers

## Objective

Convert the 4 large, content-dense modals (`BookDetailModal`, `BookCreateModal`, `BookEditModal`, and `SagaDetailModal`) from centered dialogs to edge-anchored Side Drawers on desktop (`md+`, full `h-dvh`) and tall Bottom Sheets (`max-h-[94dvh]`) on mobile (`< 768px`), powered by `SheetPresentationService` and `src/styles/sheets.css`.

---

## Target Components (4)

1. `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}`
   - Keep the generous 2-column desktop width (`md:max-w-4xl lg:max-w-5xl xl:max-w-6xl`), `data-drawer-side` attribute (`[attr.data-drawer-side]="sheetPresentation.resolvedDrawerSide()"`), and `z-50` stacking above docks.
   - Ensure internal scroll region (`flex-1 overflow-y-auto`) and sticky/pinned header/footer stay cleanly inside `h-dvh` on `md+` and `max-h-[94dvh]` on `< md`.
   - Preserve `@defer` child modals (`ebook-converter-modal`, `ebook-attach-modal`, `audiobook-attach-modal`, `quote-card-preview-modal`, `entity-share-modal`) and confirm dialogs stacking cleanly above it.
2. `src/app/features/books/components/modals/book-create-modal/book-create-modal.{ts,html}`
   - Edge-anchored `md:max-w-4xl lg:max-w-5xl` full-height drawer on `md+`; `max-h-[94dvh]` bottom-sheet on `< md`.
   - Preserve `shouldAutofocusTextInput()` and safe bottom padding for form submit bar.
3. `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.{ts,html}`
   - Same drawer/sheet layout as `BookCreateModal`.
   - Preserve `shouldAutofocusTextInput()` and `grid-cols-2` mobile eBook/audiobook action symmetry.
4. `src/app/features/series/components/saga-detail-modal/saga-detail-modal.{ts,html}`
   - Edge-anchored `md:max-w-4xl lg:max-w-5xl` full-height drawer on `md+`; `max-h-[94dvh]` bottom-sheet on `< md`.
   - Preserve pinned utility header, subtle `feline-hero-ears`, showcase volume grid, and Organize mode.

---

## Implementation Notes

- Inject `protected readonly sheetPresentation = inject(SheetPresentationService);` in each component.
- Replace `modal-backdrop` / `modal-panel` centered classes with:
  - Backdrop: `[class]="'sheet-backdrop fixed inset-0 z-50 flex bg-black/55 p-0 backdrop-blur-xs ' + sheetPresentation.drawerBackdropClass()"` (keeping any existing `[class.sheet-backdrop--closing]` or close handlers).
  - Panel: `[class]="sheetPresentation.drawerPanelBaseClass() + ' relative flex max-h-[94dvh] w-full <width-classes> flex-col overflow-hidden border border-subtle bg-surface shadow-2xl'"` + `[attr.data-drawer-side]="sheetPresentation.resolvedDrawerSide()"`.
- Keep all existing `data-testid`, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` handling, and backdrop click behavior intact.
- Check nested modals (e.g., opening `ebook-attach-modal` or `confirm-dialog` while `book-detail-modal` is open): ensure `z-index` layering keeps child modals/sheets and `confirm-dialog` (`z-[70]`) cleanly on top.

---

## Verification

- Update or add assertions in unit specs for the 4 modal components confirming `data-drawer-side` and `SheetPresentationService` integration.
- Run `npm run verify:quiet` and confirm all gates pass.
