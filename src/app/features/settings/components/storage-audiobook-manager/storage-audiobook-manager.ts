import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucideDynamicIcon,
  LucideExternalLink,
  LucideTrash2,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { AudiobookFormat } from '@domain/books/models/audiobook.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';

export interface StorageAudiobookEntry {
  bookId: string;
  title: string;
  author: string;
  format: AudiobookFormat;
  trackCount: number;
  sizeBytes: number;
  formattedSize: string;
}

function formatStorageBytes(bytes: number): string {
  const safeBytes = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safeBytes < 1024) {
    return `${Math.round(safeBytes)} B`;
  }
  if (safeBytes < 1024 * 1024) {
    return `${(safeBytes / 1024).toFixed(1)} KB`;
  }
  return `${(safeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

@Component({
  selector: 'app-storage-audiobook-manager',
  standalone: true,
  imports: [LucideDynamicIcon, RouterLink],
  templateUrl: './storage-audiobook-manager.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class StorageAudiobookManagerComponent {
  protected readonly i18n = inject(I18nService);
  private readonly audiobookStorage = inject(AudiobookStorageService);
  private readonly booksService = inject(BooksService);
  private readonly confirmDialogService = inject(ConfirmDialogService);

  protected readonly ChevronDown = LucideChevronDown;
  protected readonly ChevronUp = LucideChevronUp;
  protected readonly ExternalLink = LucideExternalLink;
  protected readonly Trash2 = LucideTrash2;

  readonly refreshRequested = output<void>();

  readonly isExpanded = signal(false);
  readonly deletingBookId = signal<string | null>(null);
  readonly deleteFeedback = signal<string | null>(null);

  constructor() {
    void this.audiobookStorage.ensureInitialized();
  }

  protected readonly entries = computed<StorageAudiobookEntry[]>(() => {
    const booksById = new Map(this.booksService.books().map((book) => [book.id, book]));
    const fallbackTitle = this.i18n.t().settings.storage.ebookUnknownBookTitle;

    return Array.from(this.audiobookStorage.audiobookIndex().values())
      .map((meta) => {
        const book = booksById.get(meta.bookId);
        return {
          bookId: meta.bookId,
          title: book?.title || fallbackTitle,
          author: book?.author || '',
          format: meta.format,
          trackCount: meta.trackCount,
          sizeBytes: meta.totalSizeBytes,
          formattedSize: formatStorageBytes(meta.totalSizeBytes),
        };
      })
      .sort((a, b) => b.sizeBytes - a.sizeBytes);
  });

  protected toggleExpanded(): void {
    this.isExpanded.update((expanded) => !expanded);
  }

  async deleteAudioFilesOnly(bookId: string): Promise<void> {
    if (this.deletingBookId()) {
      return;
    }

    const t = this.i18n.t().settings.storage;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.audiobookDeleteConfirmTitle,
      message: t.audiobookDeleteConfirmMessage,
      confirmLabel: t.audiobookDeleteConfirmAction,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'danger',
    });

    if (!confirmed) {
      return;
    }

    this.deletingBookId.set(bookId);
    this.deleteFeedback.set(null);

    try {
      await this.audiobookStorage.detachFromBook(bookId);
      this.deleteFeedback.set(t.audiobookDeletedFeedback);
      this.refreshRequested.emit();
    } finally {
      this.deletingBookId.set(null);
    }
  }
}
