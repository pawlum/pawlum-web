import { inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { withAddedBookFormat } from '@domain/books/utils/book-format.utils';
import {
  applyEbookMetadataMergePlan,
  buildEbookAttachment,
} from '../../../utils/ebook-metadata-merge.utils';
import { buildAudiobookAttachment } from '../../../utils/audiobook-attach.utils';
import { AudiobookAttachConfirmEvent } from '../audiobook-attach-modal/audiobook-attach-modal';
import { EbookAttachConfirmEvent } from '../ebook-attach-modal/ebook-attach-modal';

export class BookDetailMediaController {
  private readonly i18n = inject(I18nService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly booksService = inject(BooksService);
  private readonly audiobookStorage = inject(AudiobookStorageService);
  private readonly ebookStorage = inject(EbookStorageService);
  constructor(private readonly book: () => Book | undefined) {}
  readonly isEbookAttachOpen = signal<boolean>(false);
  readonly isEbookConverterOpen = signal<boolean>(false);
  readonly ebookAttachMode = signal<'attach' | 'replace'>('attach');
  readonly isEbookBusy = signal<boolean>(false);
  readonly isAudiobookAttachOpen = signal<boolean>(false);
  readonly audiobookAttachMode = signal<'attach' | 'replace'>('attach');
  readonly isAudiobookBusy = signal<boolean>(false);
  openEbookAttach(): void {
    this.ebookAttachMode.set('attach');
    this.isEbookAttachOpen.set(true);
  }

  async requestReplaceEbook(): Promise<void> {
    const t = this.i18n.t().ebookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmReplaceTitle,
      message: t.confirmReplaceMessage,
      confirmLabel: t.replaceAction,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'warning',
    });
    if (!confirmed) {
      return;
    }
    this.ebookAttachMode.set('replace');
    this.isEbookAttachOpen.set(true);
  }

  async requestRemoveEbook(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook?.ebook || this.isEbookBusy()) {
      return;
    }
    const t = this.i18n.t().ebookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmRemoveTitle,
      message: t.confirmRemoveMessage,
      confirmLabel: this.i18n.t().confirmDialog.delete,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'danger',
    });
    if (!confirmed) {
      return;
    }
    this.isEbookBusy.set(true);
    try {
      await this.ebookStorage.detachFromBook(currentBook.id);
    } finally {
      this.isEbookBusy.set(false);
    }
  }

  closeEbookAttachModal(): void {
    this.isEbookAttachOpen.set(false);
  }

  openEbookConverter(): void {
    this.isEbookConverterOpen.set(true);
  }

  closeEbookConverter(): void {
    this.isEbookConverterOpen.set(false);
  }

  openAudiobookAttach(): void {
    this.audiobookAttachMode.set('attach');
    this.isAudiobookAttachOpen.set(true);
  }

  async requestReplaceAudiobook(): Promise<void> {
    const t = this.i18n.t().audiobookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmReplaceTitle,
      message: t.confirmReplaceMessage,
      confirmLabel: t.replaceAction,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'warning',
    });
    if (!confirmed) return;
    this.audiobookAttachMode.set('replace');
    this.isAudiobookAttachOpen.set(true);
  }

  async requestRemoveAudiobook(): Promise<void> {
    const currentBook = this.book();
    if (!currentBook?.audiobook || this.isAudiobookBusy()) return;
    const t = this.i18n.t().audiobookAttach;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmRemoveTitle,
      message: t.confirmRemoveMessage,
      confirmLabel: this.i18n.t().confirmDialog.delete,
      cancelLabel: this.i18n.t().confirmDialog.cancel,
      severity: 'danger',
    });
    if (!confirmed) return;
    this.isAudiobookBusy.set(true);
    try {
      await this.audiobookStorage.detachFromBook(currentBook.id);
    } finally {
      this.isAudiobookBusy.set(false);
    }
  }

  closeAudiobookAttachModal(): void {
    this.isAudiobookAttachOpen.set(false);
  }

  async onAudiobookAttachConfirmed(event: AudiobookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    this.isAudiobookAttachOpen.set(false);
    if (!currentBook || this.isAudiobookBusy()) return;

    this.isAudiobookBusy.set(true);
    try {
      const now = new Date().toISOString();
      const { trackRecords, metadata, summary } = buildAudiobookAttachment(
        currentBook.id,
        event.tracks,
        { narrator: event.narrator, uploadedAt: now }
      );
      await this.audiobookStorage.saveBundle(trackRecords, metadata);

      const mergedPatch: Partial<Book> = {};
      for (const key of event.selectedFields) {
        if (key === 'coverUrl' && event.extracted.coverDataUrl) {
          mergedPatch.coverUrl = event.extracted.coverDataUrl;
        } else if (key === 'title' && event.extracted.title) {
          mergedPatch.title = event.extracted.title;
        } else if (key === 'author' && event.extracted.author) {
          mergedPatch.author = event.extracted.author;
        } else if (key === 'publicationYear' && event.extracted.publicationYear !== undefined) {
          mergedPatch.publicationYear = event.extracted.publicationYear;
        }
      }

      const updatedBook = withAddedBookFormat(
        {
          ...currentBook,
          ...mergedPatch,
          audiobook: summary,
          updatedAt: now,
        },
        'Audiolibro'
      );
      await this.booksService.update(currentBook.id, updatedBook);
    } finally {
      this.isAudiobookBusy.set(false);
    }
  }

  async onEbookAttachConfirmed(event: EbookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    this.isEbookAttachOpen.set(false);
    if (!currentBook || this.isEbookBusy()) {
      return;
    }

    this.isEbookBusy.set(true);
    try {
      const now = new Date().toISOString();
      const { record, summary } = buildEbookAttachment(
        currentBook.id,
        event.file,
        event.extracted,
        now
      );
      await this.ebookStorage.saveFile(record);

      const merged = applyEbookMetadataMergePlan(
        currentBook,
        event.plan,
        event.selectedFields,
        event.extracted
      );

      await this.booksService.update(currentBook.id, {
        ...currentBook,
        ...merged,
        ebook: summary,
        updatedAt: now,
      });
    } finally {
      this.isEbookBusy.set(false);
    }
  }
}
