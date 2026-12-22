# Task 29A.1: Local eBook Storage Row Layout & Linked Book Deep-Link

## Goal

Fix the Local eBook Files Manager rows inside `StorageQuotaInspectorComponent` (`/settings?tab=data`) so the book title, format, filename, and size are always clearly readable at all viewport widths (`320px–1280px`) and each row links directly to the associated book in `/books?bookId=<bookId>`.

## Target Files & Line Pointers

- `src/app/features/settings/components/storage-quota-inspector/storage-quota-inspector.html` (`L167-L214`)
- `src/app/features/settings/components/storage-quota-inspector/storage-quota-inspector.ts`
- `src/app/features/settings/components/storage-quota-inspector/storage-quota-inspector.spec.ts`
- `src/app/core/i18n/domains/settings/` (short delete button label + link aria-label in `es` and `en`)

## Requirements

1. **Readable 2-Zone Row Layout:**
   - Use a responsive stacked-on-narrow / aligned-on-wide layout (`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between`) so the book title never collapses to a few characters next to the delete button.
   - Allow the title to wrap up to 2 lines (`line-clamp-2`) instead of aggressively truncating on mobile, and display format badge (`EPUB`, `CBZ`, etc.), author, and `fileName` cleanly on a secondary metadata line.
2. **Direct Link to Linked Book:**
   - Render the book title (with a subtle `ExternalLink` or `BookOpen` icon) as an accessible `<a [routerLink]="['/books']" [queryParams]="{ bookId: entry.bookId }">` with `data-testid="ebook-storage-book-link-{{ entry.bookId }}"` and clear hover/focus-visible accent styling.
   - Keep an accessible `aria-label` (e.g., `"Open <title> in catalog"` / `"Abrir <title> en el catálogo"`).
3. **Compact Delete Action:**
   - Replace the overly long visible button label (`"Eliminar solo archivo eBook"`) with a concise label (`"Eliminar"` / `"Remove"`) paired with the `Trash2` icon, while keeping the full descriptive text in `[attr.aria-label]` and `[title]` so users still understand only the local binary file is removed (book metadata & reading logs stay intact).
   - Maintain `min-h-[44px]` WCAG touch target and `tabular-nums` on the formatted byte size.

## Acceptance Criteria

- [ ] Book title is fully legible at `320px`, `375px`, and `1280px` with zero horizontal overflow.
- [ ] Clicking a row's book link navigates to `/books?bookId=<bookId>` and opens `BookDetailModalComponent`.
- [ ] Clicking Delete still triggers `deleteEbookFileOnly(entry.bookId)` with confirmation dialog and preserves book metadata.
- [ ] Unit tests in `storage-quota-inspector.spec.ts` cover link rendering, `queryParams`, and delete flow.
