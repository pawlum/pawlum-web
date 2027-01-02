import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideHeadphones } from '@core/icons/lucide-icons';
import { Book } from '@domain/books/models/book.model';
import { formatEbookFileSize } from '../../../../../utils/ebook-metadata-merge.utils';
import {
  formatAudioDuration,
  formatAudioFileSize,
} from '../../../../../utils/audiobook-attach.utils';

@Component({
  selector: 'app-book-detail-media-cards',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './book-detail-media-cards.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-4' },
})
export class BookDetailMediaCardsComponent {
  readonly book = input.required<Book>();
  readonly isEbookBusy = input(false);
  readonly isAudiobookBusy = input(false);
  readonly replaceEbook = output<void>();
  readonly removeEbook = output<void>();
  readonly convertEbook = output<void>();
  readonly attachEbook = output<void>();
  readonly listen = output<string>();
  readonly replaceAudiobook = output<void>();
  readonly removeAudiobook = output<void>();
  readonly attachAudiobook = output<void>();
  protected readonly i18n = inject(I18nService);
  protected readonly Headphones = LucideHeadphones;
  protected readonly formatEbookSize = formatEbookFileSize;
  protected readonly formatAudioDuration = formatAudioDuration;
  protected readonly formatAudioSize = formatAudioFileSize;
}
