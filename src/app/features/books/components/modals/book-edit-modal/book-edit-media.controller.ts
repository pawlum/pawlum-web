import { inject, signal, Signal, WritableSignal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { ConfirmDialogService } from '@core/services/confirm-dialog.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { withAddedBookFormat } from '@domain/books/utils/book-format.utils';
import { BookFormGroup } from '../../../utils/book-form.utils';
import { ebookMetadataFormPatch } from '../../../utils/book-modal-enrichment.utils';
import { buildAudiobookMetadataPatches } from '../../../utils/book-edit-diff.utils';
import {
  applyEbookMetadataMergePlan,
  buildEbookAttachment,
  formatEbookFileSize,
} from '../../../utils/ebook-metadata-merge.utils';
import {
  buildAudiobookAttachment,
  formatAudioDuration,
  formatAudioFileSize,
} from '../../../utils/audiobook-attach.utils';
import { AudiobookAttachConfirmEvent } from '../audiobook-attach-modal/audiobook-attach-modal';
import { EbookAttachConfirmEvent } from '../ebook-attach-modal/ebook-attach-modal';

export class BookEditMediaController {
  private readonly i18n = inject(I18nService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly booksService = inject(BooksService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly audiobookStorage = inject(AudiobookStorageService);
  readonly isEbookAttachOpen = signal(false);
  readonly ebookAttachMode = signal<'attach' | 'replace'>('attach');
  readonly isEbookBusy = signal(false);
  readonly isAudiobookAttachOpen = signal(false);
  readonly audiobookAttachMode = signal<'attach' | 'replace'>('attach');
  readonly isAudiobookBusy = signal(false);
  constructor(
    private readonly book: Signal<Book | undefined>,
    private readonly editForm: BookFormGroup,
    private readonly selectedGenres: WritableSignal<string[]>,
    private readonly providerApprovedYear: WritableSignal<number | null>
  ) {}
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

  readonly formatEbookSize = formatEbookFileSize;
  readonly formatAudioDuration = formatAudioDuration;
  readonly formatAudioSize = formatAudioFileSize;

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

      const { mergedPatch, formPatch, approvedYear } = buildAudiobookMetadataPatches(event);
      if (approvedYear !== undefined) this.providerApprovedYear.set(approvedYear);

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
      formPatch['format'] = updatedBook.format;
      formPatch['formats'] = updatedBook.formats;
      this.editForm.patchValue(formPatch);
    } finally {
      this.isAudiobookBusy.set(false);
    }
  }

  async onEbookAttachConfirmed(event: EbookAttachConfirmEvent): Promise<void> {
    const currentBook = this.book();
    this.isEbookAttachOpen.set(false);
    if (!currentBook || this.isEbookBusy()) return;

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

      const updatedBook: Book = withAddedBookFormat(
        {
          ...currentBook,
          ...merged,
          ebook: summary,
          updatedAt: now,
        },
        'Ebook'
      );
      await this.booksService.update(currentBook.id, updatedBook);

      const { formPatch, genres, approvedYear } = ebookMetadataFormPatch(merged, currentBook);
      formPatch['format'] = updatedBook.format;
      formPatch['formats'] = updatedBook.formats;
      if (genres !== undefined) this.selectedGenres.set(genres);
      if (approvedYear !== undefined) this.providerApprovedYear.set(approvedYear);
      this.editForm.patchValue(formPatch);
    } finally {
      this.isEbookBusy.set(false);
    }
  }
}
