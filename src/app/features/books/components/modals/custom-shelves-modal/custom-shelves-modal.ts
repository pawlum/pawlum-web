import { getLocaleCollator } from '@core/utils/date-formatter';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideBookmark,
  LucideBookOpen,
  LucideCheck,
  LucideEdit2,
  LucideFilter,
  LucideIconComponent,
  LucideTrash2,
  LucideX,
} from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  MAX_SHELF_NAME_LENGTH,
  normalizeShelfKey,
  normalizeShelfTag,
} from '@domain/books/utils/tag-normalization.utils';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';

export interface CustomShelfCardItem {
  readonly key: string;
  readonly name: string;
  readonly count: number;
  readonly previewBooks: readonly Book[];
}

export interface ShelfRenamedEvent {
  readonly oldName: string;
  readonly newName: string;
}

@Component({
  selector: 'app-custom-shelves-modal',
  standalone: true,
  imports: [LucideIconComponent, ResolveCoverPipe],
  templateUrl: './custom-shelves-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class CustomShelvesModalComponent {
  private readonly booksService = inject(BooksService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly i18n = inject(I18nService);

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');

  readonly selectedShelves = input<readonly string[]>([]);

  readonly shelfSelected = output<string>();
  readonly shelfRenamed = output<ShelfRenamedEvent>();
  readonly shelfRemoved = output<string>();
  readonly closed = output<void>();

  protected readonly BookmarkIcon = LucideBookmark;
  protected readonly BookOpenIcon = LucideBookOpen;
  protected readonly CheckIcon = LucideCheck;
  protected readonly EditIcon = LucideEdit2;
  protected readonly FilterIcon = LucideFilter;
  protected readonly TrashIcon = LucideTrash2;
  protected readonly CloseIcon = LucideX;
  protected readonly maxShelfLength = MAX_SHELF_NAME_LENGTH;

  protected readonly editingShelfKey = signal<string | null>(null);
  protected readonly renameDraft = signal<string>('');
  protected readonly renameError = signal<string | null>(null);
  protected readonly isMutating = signal<boolean>(false);

  protected readonly selectedKeys = computed(() => {
    const keys = new Set<string>();
    for (const shelf of this.selectedShelves()) {
      const key = normalizeShelfKey(shelf);
      if (key) {
        keys.add(key);
      }
    }
    return keys;
  });

  protected readonly shelfCards = computed<readonly CustomShelfCardItem[]>(() => {
    const map = new Map<string, { name: string; count: number; previewBooks: Book[] }>();

    for (const book of this.booksService.books()) {
      const shelves = book.shelves;
      if (!shelves || shelves.length === 0) {
        continue;
      }

      const seenInBook = new Set<string>();
      for (const rawShelf of shelves) {
        const displayName = normalizeShelfTag(rawShelf);
        const key = normalizeShelfKey(displayName);
        if (!key || seenInBook.has(key)) {
          continue;
        }
        seenInBook.add(key);

        let entry = map.get(key);
        if (!entry) {
          entry = { name: displayName, count: 0, previewBooks: [] };
          map.set(key, entry);
        }
        entry.count += 1;
        if (entry.previewBooks.length < 3) {
          entry.previewBooks.push(book);
        } else if (book.coverUrl && !entry.previewBooks.every((b) => Boolean(b.coverUrl))) {
          const noCoverIdx = entry.previewBooks.findIndex((b) => !b.coverUrl);
          if (noCoverIdx !== -1) {
            entry.previewBooks[noCoverIdx] = book;
          }
        }
      }
    }

    const collator = getLocaleCollator(this.i18n.intlLocale());
    return Array.from(map.entries())
      .map(([key, value]) => ({
        key,
        name: value.name,
        count: value.count,
        previewBooks: value.previewBooks,
      }))
      .sort((a, b) => b.count - a.count || collator.compare(a.name, b.name));
  });

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => {
      this.uiState.releaseScrollLock();
    });

    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected onEscape(): void {
    if (this.editingShelfKey() !== null) {
      this.cancelRename();
      return;
    }
    this.close();
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  protected selectShelf(name: string): void {
    if (this.editingShelfKey() !== null || this.isMutating()) {
      return;
    }
    this.shelfSelected.emit(name);
  }

  protected startRename(shelf: CustomShelfCardItem): void {
    if (this.isMutating()) {
      return;
    }
    this.editingShelfKey.set(shelf.key);
    this.renameDraft.set(shelf.name);
    this.renameError.set(null);

    queueMicrotask(() => {
      const inputEl = this.renameInput()?.nativeElement;
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      }
    });
  }

  protected cancelRename(): void {
    this.editingShelfKey.set(null);
    this.renameDraft.set('');
    this.renameError.set(null);
  }

  protected onRenameInput(value: string): void {
    this.renameDraft.set(value);
    if (this.renameError()) {
      this.renameError.set(null);
    }
  }

  protected async submitRename(shelf: CustomShelfCardItem): Promise<void> {
    if (this.isMutating()) {
      return;
    }

    const normalizedNext = normalizeShelfTag(this.renameDraft());
    if (!normalizedNext) {
      this.renameError.set(this.i18n.t().catalog.shelvesModal.renameEmptyError);
      return;
    }

    if (normalizedNext === shelf.name) {
      this.cancelRename();
      return;
    }

    this.isMutating.set(true);
    try {
      const updated = await this.booksService.renameShelf(shelf.name, normalizedNext);
      if (updated > 0) {
        this.shelfRenamed.emit({ oldName: shelf.name, newName: normalizedNext });
      }
      this.cancelRename();
    } finally {
      this.isMutating.set(false);
    }
  }

  protected async confirmRemoveShelf(shelf: CustomShelfCardItem): Promise<void> {
    if (this.isMutating()) {
      return;
    }

    const t = this.i18n.t();
    const confirmed = await this.confirmDialog.confirm({
      title: t.catalog.shelvesModal.confirmRemoveTitle,
      message: t.catalog.shelvesModal.confirmRemoveMessage
        .replace('{name}', shelf.name)
        .replace('{count}', String(shelf.count)),
      confirmLabel: t.confirmDialog.delete,
      cancelLabel: t.confirmDialog.cancel,
      severity: 'danger',
    });

    if (!confirmed) {
      return;
    }

    this.isMutating.set(true);
    try {
      const updated = await this.booksService.removeShelf(shelf.name);
      if (updated > 0) {
        this.shelfRemoved.emit(shelf.name);
      }
    } finally {
      this.isMutating.set(false);
    }
  }

  protected formatBookCount(count: number): string {
    const m = this.i18n.t().catalog.shelvesModal;
    return count === 1 ? m.bookCountSingular : m.bookCountPlural.replace('{count}', String(count));
  }
}
