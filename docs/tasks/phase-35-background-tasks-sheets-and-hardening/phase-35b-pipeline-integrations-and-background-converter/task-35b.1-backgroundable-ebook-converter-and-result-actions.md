# Task 35B.1: Backgroundable eBook Converter & Direct Result Actions

## Objective

Upgrade `EbookConverterService`, `<app-ebook-converter-modal>`, and `<app-ebook-converter-panel>` so format conversions run as tracked background tasks that can be minimized without aborting the Web Worker, and allow downloading or replacing the linked eBook directly from the completed task card in `<app-background-tasks-panel>`.

## Target Files & Line Pointers

- **Edit:** `src/app/features/settings/services/ebook-converter.service.ts` (lines 1–414: add background-safe orchestration helper `startBackgroundConversion(...)` or integrate `BackgroundTaskService` with `AbortController`, live progress `0–100%`, result caching until dismiss, and `onDispose` cleanup)
- **Edit:** `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.ts` (lines 1–382) & `ebook-converter-modal.html` (add **"Minimize / Continue in background"** button while `isConverting()` is `true`; ensure closing via Minimize does **NOT** abort the active `AbortController` — only explicit **Cancel** aborts it)
- **Edit:** `src/app/features/settings/components/ebook-converter-panel/ebook-converter-panel.ts` & `ebook-converter-panel.html` (register standalone `/settings?tab=data` conversions in `BackgroundTaskService` with Download action on completion)
- **Edit:** `src/app/features/settings/utils/ebook-converter.i18n.ts` & `ebook-converter.en.i18n.ts` (add `minimizeAction`, `minimizedToast`, `replaceLinkedAction`, `downloadAction` copy)
- **Edit / Add specs:** `src/app/features/settings/services/ebook-converter.service.spec.ts` & `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.spec.ts`

## Detailed Specification

### 1. Non-Destructive Modal Minimization

- In `<app-ebook-converter-modal>`:
  - When `isConverting()` is `true`:
    - Display a clear secondary button **"Seguir en segundo plano"** / **"Continue in background"** (`data-testid="ebook-converter-minimize-btn"`, `min-h-[44px]`).
    - Clicking **Continue in background** (or backdrop/Escape when minimizing is chosen) sets `isMinimized = true`, closes the modal smoothly **without** calling `abortController.abort()`, and shows a brief confirmation via `UiStateService.showToast(...)` (or leaves the active `<app-background-tasks-pill>` visibly ticking).
    - Clicking the explicit **Cancel** button inside either the modal OR `<app-background-tasks-panel>` aborts the `AbortController`, terminates/cancels the worker job, and transitions the task to `'cancelled'`.
  - In `ngOnDestroy()`: only abort `abortController` if the modal was closed via explicit cancel (never when minimized!).

### 2. Actionable Completion in Background Task Center

- When a book-linked conversion finishes in the background (or while open):
  - Mark the `BackgroundTaskHandle` as `complete(...)` with:
    - Subtitle: output filename + size + duration (e.g. `Libro.epub · 1.2 MB · 0.8s`).
    - Action 1 (`kind: 'primary'`): **Descargar** / **Download** (`triggerConvertedBlobDownload(result)`).
    - Action 2 (`kind: 'secondary'`, only when linked to a `Book` AND `isReaderSupportedTargetFormat(targetFormat)` is `true`, i.e., NOT `.rtf`): **Reemplazar eBook** / **Replace eBook** — safely saves the converted `EbookFileRecord` to `EbookStorageService`, updates `Book.ebook` metadata while preserving physical `Book.totalPages` and reading annotations, and shows a confirmation toast.
    - `onDispose`: drops references to the converted `Uint8Array`/`Blob` so memory is freed immediately when dismissed or evicted from the 10-item history.
- If the conversion fails (e.g. corrupted file / unsupported / worker error):
  - Call `taskHandle.fail(mappedErrorMessage, { onRetry: () => retryConversion() })` so the user can retry with 1 click from the panel.

## Acceptance Criteria

1. Minimizing `<app-ebook-converter-modal>` during conversion closes the modal immediately while the Web Worker completes in the background and updates `<app-background-tasks-pill>` live.
2. Cancelling from `<app-background-tasks-panel>` aborts the worker cleanly.
3. Completed conversion task offers **Download** (and **Replace eBook** for reader-supported formats on book-linked conversions, never for `.rtf`) directly from the task panel.
4. Standalone conversions in `/settings?tab=data` (`<app-ebook-converter-panel>`) also register in `BackgroundTaskService` with Download + Cancel + Retry.
5. `npm run verify:quiet` passes cleanly.
