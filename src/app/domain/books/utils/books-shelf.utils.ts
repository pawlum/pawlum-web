import { Signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { UndoHistoryService } from '@core/services/undo-history.service';
import { Book } from '@domain/books/models/book.model';
import {
  buildShelfRemovalBatch,
  buildShelfRenameBatch,
} from '@domain/books/utils/books-mutation.utils';
import { runShelfBatchWithUndo } from '@domain/books/utils/books-cascade.utils';

interface ShelfDeps {
  books: Signal<Book[]>;
  i18n: I18nService;
  uiState: UiStateService;
  undoHistory: UndoHistoryService;
  updateMany: (books: Book[]) => Promise<boolean>;
}

export async function renameShelf(
  oldShelf: string,
  newShelf: string,
  deps: ShelfDeps
): Promise<number> {
  const batch = buildShelfRenameBatch(deps.books(), oldShelf, newShelf);
  if (batch.afterBooks.length === 0 || !batch.normalizedNew) return 0;
  const t = deps.i18n.t();
  return runShelfBatchWithUndo(
    batch.beforeBooks,
    batch.afterBooks,
    t.undo.shelfRenamed.replace('{old}', oldShelf).replace('{next}', batch.normalizedNew),
    t.catalog.shelvesModal.renamedToast
      .replace('{old}', oldShelf)
      .replace('{next}', batch.normalizedNew)
      .replace('{count}', String(batch.afterBooks.length)),
    t.toast.undoAction,
    t.books.persistenceError,
    (items) => deps.updateMany(items),
    deps.undoHistory,
    deps.uiState
  );
}

export async function removeShelf(shelf: string, deps: ShelfDeps): Promise<number> {
  const batch = buildShelfRemovalBatch(deps.books(), shelf);
  if (batch.afterBooks.length === 0) return 0;
  const t = deps.i18n.t();
  return runShelfBatchWithUndo(
    batch.beforeBooks,
    batch.afterBooks,
    t.undo.shelfRemoved.replace('{name}', shelf),
    t.catalog.shelvesModal.removedToast
      .replace('{name}', shelf)
      .replace('{count}', String(batch.afterBooks.length)),
    t.toast.undoAction,
    t.books.persistenceError,
    (items) => deps.updateMany(items),
    deps.undoHistory,
    deps.uiState
  );
}
