import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideIconComponent, LucideX } from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import {
  buildLegacyNotesMigrationUpdates,
  LegacyNotesMigrationMode,
} from '../../utils/metadata-audit.utils';

@Component({
  selector: 'app-legacy-notes-migration-modal',
  standalone: true,
  imports: [ResolveCoverPipe, LucideIconComponent],
  templateUrl: './legacy-notes-migration-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape($event)',
  },
})
export class LegacyNotesMigrationModalComponent implements AfterViewInit, OnDestroy {
  private readonly booksService = inject(BooksService);
  private readonly uiState = inject(UiStateService);
  protected readonly i18n = inject(I18nService);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;
  protected readonly iconClose = LucideX;

  readonly candidates = input.required<readonly Book[]>();
  readonly closed = output<void>();
  readonly migrated = output<number>();

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  readonly mode = signal<LegacyNotesMigrationMode>('copy');
  readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  readonly isSaving = signal<boolean>(false);

  readonly selectedCount = computed(() => {
    const selected = this.selectedIds();
    return this.candidates().filter((book) => selected.has(book.id)).length;
  });

  readonly allSelected = computed(() => {
    const list = this.candidates();
    return list.length > 0 && this.selectedCount() === list.length;
  });

  constructor() {
    this.uiState.acquireScrollLock();

    effect(() => {
      const list = this.candidates();
      this.selectedIds.set(new Set(list.map((book) => book.id)));
    });
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.closeButton()?.nativeElement.focus({ preventScroll: true }));
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected handleEscape(event: Event): void {
    if (this.isSaving()) {
      return;
    }
    event.preventDefault();
    this.closeController.close(() => this.closed.emit());
  }

  protected close(): void {
    if (this.isSaving()) {
      return;
    }
    this.closeController.close(() => this.closed.emit());
  }

  protected setMode(nextMode: LegacyNotesMigrationMode): void {
    this.mode.set(nextMode);
  }

  protected isSelected(bookId: string): boolean {
    return this.selectedIds().has(bookId);
  }

  protected toggleBook(bookId: string): void {
    this.selectedIds.update((current) => {
      const next = new Set(current);
      if (next.has(bookId)) {
        next.delete(bookId);
      } else {
        next.add(bookId);
      }
      return next;
    });
  }

  protected selectAll(): void {
    this.selectedIds.set(new Set(this.candidates().map((book) => book.id)));
  }

  protected clearAll(): void {
    this.selectedIds.set(new Set());
  }

  protected async applyMigration(): Promise<void> {
    if (this.isSaving()) {
      return;
    }

    const updates = buildLegacyNotesMigrationUpdates(
      this.candidates(),
      this.selectedIds(),
      this.mode()
    );

    if (updates.length === 0) {
      return;
    }

    this.isSaving.set(true);
    try {
      const persisted = await this.booksService.updateMany(updates);
      if (!persisted) {
        this.uiState.showToast(this.i18n.t().books.persistenceError);
        return;
      }

      this.uiState.showToast(
        this.i18n
          .t()
          .settings.coverEnrichment.legacyNotesSuccessToast.replace(
            '{count}',
            String(updates.length)
          )
      );
      this.migrated.emit(updates.length);
      this.closeController.close(() => this.closed.emit());
    } finally {
      this.isSaving.set(false);
    }
  }
}
