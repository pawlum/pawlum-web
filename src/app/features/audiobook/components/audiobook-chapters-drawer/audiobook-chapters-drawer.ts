import { ChangeDetectionStrategy, Component, DestroyRef, inject, output } from '@angular/core';
import { LucideDynamicIcon, LucideListMusic, LucideX } from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import type { AudiobookChapter } from '@domain/books/models/audiobook.model';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { formatTimestampLabel } from '@features/audiobook/utils/audiobook-playback.utils';

@Component({
  selector: 'app-audiobook-chapters-drawer',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-chapters-drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class AudiobookChaptersDrawerComponent {
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  readonly closed = output<void>();

  protected readonly ListMusicIcon = LucideListMusic;
  protected readonly CloseIcon = LucideX;

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => this.uiState.releaseScrollLock());
  }

  protected formatChapterStart(seconds: number): string {
    return formatTimestampLabel(seconds);
  }

  protected formatChapterDuration(chapter: AudiobookChapter, index: number): string {
    const nextStart = this.player.chapters()[index + 1]?.startSeconds;
    const end =
      chapter.endSeconds !== undefined
        ? chapter.endSeconds
        : nextStart !== undefined
          ? nextStart
          : this.player.totalDurationSeconds();
    const duration = Math.max(0, end - chapter.startSeconds);
    return duration > 0 ? formatTimestampLabel(duration) : '';
  }

  protected async selectChapter(index: number): Promise<void> {
    await this.player.jumpToChapter(index);
    if (!this.destroyRef.destroyed) this.closed.emit();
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
