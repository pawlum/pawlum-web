import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideDynamicIcon,
  LucideHeadphones,
  LucideTrash2,
  LucideUpload,
  LucideX,
} from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { estimateBrowserStorageQuota } from '@core/utils/indexeddb-client.utils';
import { AudiobookExtractedMetadata } from '@domain/books/models/audiobook.model';
import { Book } from '@domain/books/models/book.model';
import { AudiobookMetadataExtractorService } from '../../../services/audiobook-metadata-extractor.service';
import {
  AudiobookExtractorError,
  StagedAudiobookTrack,
  buildChaptersFromTracks,
  evaluateQuotaHeadroom,
  formatAudioDuration,
  formatAudioFileSize,
} from '../../../utils/audiobook-attach.utils';

export type AudiobookAttachMode = 'attach' | 'replace';
export type AudiobookMergeFieldKey = 'coverUrl' | 'title' | 'author' | 'publicationYear';

export interface AudiobookAttachConfirmEvent {
  tracks: StagedAudiobookTrack[];
  extracted: AudiobookExtractedMetadata;
  narrator?: string;
  selectedFields: AudiobookMergeFieldKey[];
}

interface AudiobookMergeCandidate {
  key: AudiobookMergeFieldKey;
  value: string | number;
  isCover?: boolean;
}

@Component({
  selector: 'app-audiobook-attach-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-attach-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
})
export class AudiobookAttachModalComponent implements AfterViewInit, OnDestroy {
  private readonly uiState = inject(UiStateService);
  private readonly extractor = inject(AudiobookMetadataExtractorService);
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly mode = input<AudiobookAttachMode>('attach');
  readonly existingBook = input<Book | null>(null);
  readonly initialFiles = input<File[] | null>(null);

  readonly closed = output<void>();
  readonly confirmed = output<AudiobookAttachConfirmEvent>();

  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly selectFilesButton =
    viewChild<ElementRef<HTMLButtonElement>>('selectFilesButton');

  protected readonly Headphones = LucideHeadphones;
  protected readonly Upload = LucideUpload;
  protected readonly ArrowUp = LucideArrowUp;
  protected readonly ArrowDown = LucideArrowDown;
  protected readonly Trash2 = LucideTrash2;
  protected readonly CloseIcon = LucideX;

  protected readonly isClosing = signal(false);
  protected readonly isDragOver = signal(false);
  protected readonly isExtracting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly stagedTracks = signal<StagedAudiobookTrack[]>([]);
  protected readonly extractedMetadata = signal<AudiobookExtractedMetadata | null>(null);
  protected readonly narratorDraft = signal('');
  protected readonly selectedFieldKeys = signal<Set<AudiobookMergeFieldKey>>(new Set());

  protected readonly quotaUsageBytes = signal<number | null>(null);
  protected readonly quotaTotalBytes = signal<number | null>(null);

  protected readonly modalTitle = computed(() => {
    const t = this.i18n.t().audiobookAttach;
    return this.mode() === 'replace' ? t.replaceTitle : t.attachTitle;
  });

  protected readonly confirmButtonLabel = computed(() => {
    const t = this.i18n.t().audiobookAttach;
    return this.mode() === 'replace' ? t.confirmReplaceAction : t.confirmAttachAction;
  });

  protected readonly totalSizeBytes = computed(() =>
    this.stagedTracks().reduce((sum, track) => sum + track.sizeBytes, 0)
  );

  protected readonly totalDurationSeconds = computed(() =>
    this.stagedTracks().reduce((sum, track) => sum + track.durationSeconds, 0)
  );

  protected readonly chapterCount = computed(
    () => buildChaptersFromTracks(this.stagedTracks()).length
  );

  protected readonly quotaCheck = computed(() =>
    evaluateQuotaHeadroom(this.totalSizeBytes(), this.quotaUsageBytes(), this.quotaTotalBytes())
  );

  protected readonly quotaPercent = computed(() => {
    const quota = this.quotaTotalBytes();
    const usage = this.quotaUsageBytes();
    if (quota === null || usage === null || quota <= 0) return 0;
    return Math.min(100, Math.round(((usage + this.totalSizeBytes()) / quota) * 100));
  });

  protected readonly mergeCandidates = computed<AudiobookMergeCandidate[]>(() => {
    const extracted = this.extractedMetadata();
    if (!extracted) return [];
    const list: AudiobookMergeCandidate[] = [];
    if (extracted.coverDataUrl) {
      list.push({ key: 'coverUrl', value: extracted.coverDataUrl, isCover: true });
    }
    if (extracted.title) {
      list.push({ key: 'title', value: extracted.title });
    }
    if (extracted.author) {
      list.push({ key: 'author', value: extracted.author });
    }
    if (extracted.publicationYear !== undefined) {
      list.push({ key: 'publicationYear', value: extracted.publicationYear });
    }
    return list;
  });

  protected readonly canConfirm = computed(
    () =>
      this.stagedTracks().length > 0 &&
      this.extractedMetadata() !== null &&
      !this.isExtracting() &&
      this.quotaCheck().status !== 'exceeded'
  );

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => {
      if (this.closeTimerId !== null) {
        clearTimeout(this.closeTimerId);
        this.closeTimerId = null;
      }
    });
    void this.refreshQuotaEstimate();
  }

  ngAfterViewInit(): void {
    const initial = this.initialFiles();
    if (initial && initial.length > 0) {
      void this.processFiles(initial);
      return;
    }
    this.selectFilesButton()?.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected openFilePicker(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected onFileInputChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const files = inputEl.files ? Array.from(inputEl.files) : [];
    if (files.length > 0) {
      void this.processFiles(files);
    }
    inputEl.value = '';
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
    const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
    if (files.length > 0) {
      void this.processFiles(files);
    }
  }

  async processFiles(files: readonly File[]): Promise<void> {
    this.errorMessage.set(null);
    this.isExtracting.set(true);
    this.stagedTracks.set([]);
    this.extractedMetadata.set(null);
    this.selectedFieldKeys.set(new Set());

    try {
      const result = await this.extractor.extractBundle(files);
      this.stagedTracks.set(result.tracks);
      this.extractedMetadata.set(result.extracted);
      this.narratorDraft.set(result.extracted.narrator ?? '');

      const book = this.existingBook();
      const defaults = new Set<AudiobookMergeFieldKey>();
      if (result.extracted.coverDataUrl && !book?.coverUrl) defaults.add('coverUrl');
      if (result.extracted.title && !book?.title?.trim()) defaults.add('title');
      if (result.extracted.author && !book?.author?.trim()) defaults.add('author');
      if (result.extracted.publicationYear !== undefined && !book?.publicationYear) {
        defaults.add('publicationYear');
      }
      this.selectedFieldKeys.set(defaults);

      await this.refreshQuotaEstimate();
    } catch (error) {
      this.errorMessage.set(this.resolveError(error));
    } finally {
      this.isExtracting.set(false);
    }
  }

  protected moveTrack(index: number, direction: -1 | 1): void {
    const target = index + direction;
    this.stagedTracks.update((current) => {
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  protected removeTrack(index: number): void {
    this.stagedTracks.update((current) => current.filter((_, i) => i !== index));
    if (this.stagedTracks().length === 0) {
      this.extractedMetadata.set(null);
      this.selectedFieldKeys.set(new Set());
    }
  }

  protected onNarratorInput(event: Event): void {
    this.narratorDraft.set((event.target as HTMLInputElement).value);
  }

  protected toggleMergeField(key: AudiobookMergeFieldKey): void {
    this.selectedFieldKeys.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected isMergeFieldSelected(key: AudiobookMergeFieldKey): boolean {
    return this.selectedFieldKeys().has(key);
  }

  protected getMergeFieldLabel(key: AudiobookMergeFieldKey): string {
    const t = this.i18n.t().audiobookAttach;
    switch (key) {
      case 'coverUrl':
        return t.fieldCover;
      case 'title':
        return t.fieldTitle;
      case 'author':
        return t.fieldAuthor;
      case 'publicationYear':
        return t.fieldYear;
    }
  }

  protected confirmSelection(): void {
    const tracks = this.stagedTracks();
    const extracted = this.extractedMetadata();
    if (!extracted || tracks.length === 0 || !this.canConfirm()) return;

    const narrator = this.narratorDraft().trim() || undefined;
    const chapters = buildChaptersFromTracks(tracks);

    this.confirmed.emit({
      tracks,
      extracted: {
        ...extracted,
        durationSeconds: Math.round(this.totalDurationSeconds() * 100) / 100,
        chapters,
        ...(narrator ? { narrator } : {}),
      },
      ...(narrator ? { narrator } : {}),
      selectedFields: Array.from(this.selectedFieldKeys()),
    });
  }

  protected formatDuration(seconds: number): string {
    return formatAudioDuration(seconds);
  }

  protected formatSize(bytes: number): string {
    return formatAudioFileSize(bytes);
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) this.cancel();
  }

  protected handleEscape(): void {
    this.cancel();
  }

  protected cancel(): void {
    if (this.isClosing()) return;
    this.isClosing.set(true);
    if (this.closeTimerId !== null) clearTimeout(this.closeTimerId);
    this.closeTimerId = window.setTimeout(() => {
      this.closeTimerId = null;
      this.closed.emit();
    }, 180);
  }

  private async refreshQuotaEstimate(): Promise<void> {
    const estimate = await estimateBrowserStorageQuota();
    this.quotaUsageBytes.set(estimate.usageBytes);
    this.quotaTotalBytes.set(estimate.quotaBytes);
  }

  private resolveError(error: unknown): string {
    const t = this.i18n.t().audiobookAttach;
    if (error instanceof AudiobookExtractorError) {
      switch (error.code) {
        case 'UNSUPPORTED_FORMAT':
          return t.errorUnsupportedFormat;
        case 'TOO_MANY_TRACKS':
          return t.errorTooManyTracks;
        default:
          return t.errorExtractionFailed;
      }
    }
    return t.errorExtractionFailed;
  }
}
