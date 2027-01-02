import { Signal, signal } from '@angular/core';
import { BackgroundTaskAction } from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import {
  EbookConversionError,
  EbookConversionOptions,
  EbookConversionProgress,
  EbookConversionResult,
  isReaderSupportedTargetFormat,
} from '../models/ebook-converter.model';
import {
  BlobDownloadHandle,
  buildReplacedBookFromConversion,
  formatConverterTaskSubtitle,
  formatConverterTemplate,
  mapConverterErrorMessage,
  triggerConvertedBlobDownload,
} from './ebook-converter-ui.utils';
import type { EbookConverterCopy } from './ebook-converter.i18n';

export interface StartBackgroundConversionRequest {
  /** Source file for standalone conversions; optional when `book` is provided. */
  file?: File;
  /** Linked book for modal/library conversions (enables storage read + Replace eBook action). */
  book?: Book;
  options: EbookConversionOptions;
  copy?: EbookConverterCopy;
  onProgress?: (progress: EbookConversionProgress) => void;
  onDispose?: () => void;
  onReplaced?: (updatedBook: Book) => void;
}

export interface EbookBackgroundConversionHandle {
  readonly taskId: string;
  readonly signal: AbortSignal;
  readonly progress: Signal<EbookConversionProgress>;
  readonly promise: Promise<EbookConversionResult>;
  cancel(): void;
}

export interface BackgroundConversionDeps {
  backgroundTasks: BackgroundTaskService;
  uiState: UiStateService;
  confirmDialog: ConfirmDialogService;
  getEbookStorage: () => EbookStorageService;
  getBooksService: () => BooksService;
  resolveCopy: () => Promise<EbookConverterCopy>;
  executeConvert: (
    file: File,
    options: EbookConversionOptions,
    callbacks: { onProgress?: (progress: EbookConversionProgress) => void; signal?: AbortSignal }
  ) => Promise<EbookConversionResult>;
  restart: (request: StartBackgroundConversionRequest) => EbookBackgroundConversionHandle;
}

/**
 * Runs an eBook conversion tracked by `BackgroundTaskService` so closing or minimizing the UI
 * keeps the worker alive, reports progress, supports Cancel/Retry, exposes Download (and Replace
 * eBook for reader-supported book-linked outputs), and frees Blob/URL memory on dispose.
 */
export function runBackgroundEbookConversion(
  request: StartBackgroundConversionRequest,
  deps: BackgroundConversionDeps
): EbookBackgroundConversionHandle {
  const controller = new AbortController();
  const progress = signal<EbookConversionProgress>({ stage: 'reading', percent: 0 });
  const targetLabel = request.options.targetFormat.toUpperCase();
  const sourceLabel = request.book?.title ?? request.file?.name ?? 'eBook';

  let cachedResult: EbookConversionResult | null = null;
  let activeDownloads: BlobDownloadHandle[] = [];
  let isDisposed = false;
  let isReplacing = false;

  const dispose = (): void => {
    if (isDisposed) {
      return;
    }
    isDisposed = true;
    cachedResult = null;
    const downloads = activeDownloads;
    activeDownloads = [];
    for (const handle of downloads) {
      handle.revoke();
    }
    request.onDispose?.();
  };

  const initialCopy = request.copy;
  const initialTitle = initialCopy
    ? formatConverterTemplate(initialCopy.taskTitleTemplate, {
        name: sourceLabel,
        format: targetLabel,
      })
    : `${sourceLabel} → .${targetLabel}`;

  const retryConversion = (): void => {
    deps.restart({
      file: request.file,
      book: request.book,
      options: request.options,
      copy: request.copy,
    });
  };

  const taskHandle = deps.backgroundTasks.startTask({
    category: 'converter',
    title: initialTitle,
    subtitle: initialCopy?.stages.reading,
    progress: 0,
    abortController: controller,
    onDispose: dispose,
  });

  const cancel = (): void => {
    deps.backgroundTasks.cancelTask(taskHandle.id, initialCopy?.cancelledMessage);
  };

  let resolvedCopy: EbookConverterCopy | undefined = request.copy;

  const promise = (async (): Promise<EbookConversionResult> => {
    const copy = request.copy ?? (await deps.resolveCopy());
    resolvedCopy = copy;
    if (controller.signal.aborted) {
      throw new EbookConversionError('CANCELLED', 'Conversion was cancelled.');
    }

    taskHandle.update({
      title: formatConverterTemplate(copy.taskTitleTemplate, {
        name: sourceLabel,
        format: targetLabel,
      }),
      subtitle: copy.stages.reading,
    });

    let sourceFile = request.file ?? null;
    if (!sourceFile && request.book) {
      const stored = await deps.getEbookStorage().getFile(request.book.id);
      if (!stored) {
        throw new EbookConversionError('CONVERSION_FAILED', copy.sourceMissingError);
      }
      sourceFile = new File([stored.blob], stored.fileName, {
        type: stored.mimeType || 'application/octet-stream',
      });
    }

    if (!sourceFile) {
      throw new EbookConversionError('CONVERSION_FAILED', copy.sourceMissingError);
    }

    const converted = await deps.executeConvert(sourceFile, request.options, {
      signal: controller.signal,
      onProgress: (p) => {
        if (isDisposed || controller.signal.aborted) {
          return;
        }
        progress.set(p);
        taskHandle.update({
          subtitle: copy.stages[p.stage],
          progress: p.percent,
        });
        request.onProgress?.(p);
      },
    });

    if (controller.signal.aborted || isDisposed) {
      throw new EbookConversionError('CANCELLED', 'Conversion was cancelled.');
    }

    cachedResult = converted;
    progress.set({ stage: 'finalizing', percent: 100 });

    const actions: BackgroundTaskAction[] = [
      {
        id: 'download',
        label: copy.downloadAction,
        kind: 'primary',
        run: () => {
          if (isDisposed || !cachedResult) {
            return;
          }
          const downloadHandle = triggerConvertedBlobDownload(
            cachedResult.blob,
            cachedResult.fileName
          );
          activeDownloads.push(downloadHandle);
          deps.uiState.showToast(copy.downloadedToast);
        },
      },
    ];

    if (request.book && isReaderSupportedTargetFormat(converted.targetFormat)) {
      const snapshotBook = request.book;
      actions.push({
        id: 'replace',
        label: copy.replaceLinkedAction,
        kind: 'secondary',
        run: async () => {
          if (isDisposed || isReplacing || !cachedResult) {
            return;
          }
          const confirmed = await deps.confirmDialog.confirm({
            title: copy.confirmReplaceTitle,
            message: copy.confirmReplaceMessage,
            confirmLabel: copy.confirmLabel,
            cancelLabel: copy.keepOriginalLabel,
            severity: 'warning',
          });
          if (!confirmed || isDisposed || !cachedResult) {
            return;
          }
          isReplacing = true;
          try {
            const booksService = deps.getBooksService();
            const latestBook =
              typeof booksService.getById === 'function'
                ? ((await booksService.getById(snapshotBook.id)) ?? snapshotBook)
                : snapshotBook;
            const payload = buildReplacedBookFromConversion(latestBook, cachedResult);
            if (!payload) {
              return;
            }
            await deps.getEbookStorage().saveFile(payload.record);
            await booksService.update(latestBook.id, payload.updatedBook);
            deps.uiState.showToast(copy.replacedToast);
            request.onReplaced?.(payload.updatedBook);
            deps.backgroundTasks.dismissTask(taskHandle.id);
          } catch (err: unknown) {
            deps.uiState.showToast(mapConverterErrorMessage(err, copy));
          } finally {
            isReplacing = false;
          }
        },
      });
    }

    taskHandle.update({
      title: formatConverterTemplate(copy.taskDoneTitleTemplate, {
        name: sourceLabel,
        format: targetLabel,
      }),
    });
    taskHandle.complete({
      subtitle: formatConverterTaskSubtitle(converted),
      actions,
    });

    return converted;
  })();

  // Handle task state transitions and prevent unhandled rejections when UI is minimized.
  void promise.catch((err: unknown) => {
    const fallbackCopy = resolvedCopy ?? request.copy;
    if (
      controller.signal.aborted ||
      (err instanceof EbookConversionError && err.code === 'CANCELLED')
    ) {
      dispose();
      taskHandle.cancel(fallbackCopy?.cancelledMessage);
      return;
    }
    dispose();
    const message =
      err instanceof EbookConversionError && err.message === fallbackCopy?.sourceMissingError
        ? err.message
        : fallbackCopy
          ? mapConverterErrorMessage(err, fallbackCopy)
          : err instanceof Error
            ? err.message
            : 'Conversion failed.';
    taskHandle.fail(message, { onRetry: retryConversion });
  });

  return {
    taskId: taskHandle.id,
    signal: controller.signal,
    progress: progress.asReadonly(),
    promise,
    cancel,
  };
}
