import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideBookmarkPlus,
  LucideDynamicIcon,
  LucideTrash2,
  LucideX,
} from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { shouldAutofocusTextInput } from '@core/utils/device-input.utils';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { formatTimestampLabel } from '@features/audiobook/utils/audiobook-playback.utils';

@Component({
  selector: 'app-audiobook-bookmarks-drawer',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-bookmarks-drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class AudiobookBookmarksDrawerComponent implements AfterViewInit {
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  private readonly labelInput = viewChild<ElementRef<HTMLInputElement>>('labelInput');

  readonly closed = output<void>();

  protected readonly BookmarkPlusIcon = LucideBookmarkPlus;
  protected readonly TrashIcon = LucideTrash2;
  protected readonly CloseIcon = LucideX;

  protected readonly labelDraft = signal('');
  protected readonly noteDraft = signal('');
  protected readonly isSaving = signal(false);

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => this.uiState.releaseScrollLock());
  }

  ngAfterViewInit(): void {
    if (shouldAutofocusTextInput()) {
      this.labelInput()?.nativeElement.focus();
    }
  }

  protected formatTime(seconds: number): string {
    return formatTimestampLabel(seconds);
  }

  protected onLabelInput(event: Event): void {
    this.labelDraft.set((event.target as HTMLInputElement).value);
  }

  protected onNoteInput(event: Event): void {
    this.noteDraft.set((event.target as HTMLTextAreaElement).value);
  }

  protected async addBookmark(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.isSaving()) {
      return;
    }
    this.isSaving.set(true);
    try {
      await this.player.addBookmark(this.labelDraft(), this.noteDraft());
      this.labelDraft.set('');
      this.noteDraft.set('');
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async jumpToBookmark(bookmarkId: string): Promise<void> {
    await this.player.jumpToBookmark(bookmarkId);
    if (!this.destroyRef.destroyed) this.closed.emit();
  }

  protected async deleteBookmark(bookmarkId: string): Promise<void> {
    await this.player.removeBookmark(bookmarkId);
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closed.emit();
  }
}
