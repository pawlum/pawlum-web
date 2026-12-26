import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideBookOpen,
  LucideCheckCircle2,
  LucideDynamicIcon,
  LucideLoader2,
  LucideShieldCheck,
  LucideUpload,
  LucideX,
} from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { BooksService } from '@domain/books/services/books.service';
import { UiSelectComponent, UiSelectOption } from '@shared/components/ui-select/ui-select';
import {
  EreaderImportError,
  EreaderImportPreview,
  EreaderImportPreviewItem,
} from '../../models/ereader-import.model';
import {
  EreaderImportCommitResult,
  EreaderImportService,
  EreaderRowOverride,
} from '../../services/ereader-import.service';

export type EreaderImportStep = 'upload' | 'preview' | 'done';

const LINK_VALUE_PREFIX = 'link:';
const CREATE_VALUE = 'create';
const SKIP_VALUE = 'skip';

@Component({
  selector: 'app-ereader-import-modal',
  standalone: true,
  imports: [LucideDynamicIcon, UiSelectComponent],
  templateUrl: './ereader-import-modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sheet-backdrop fixed inset-0 z-50 flex items-end justify-center p-0',
    '[class.sheet-backdrop--closing]': 'isClosing()',
    '(document:keydown.escape)': 'onEscapeKey($event)',
  },
})
export class EreaderImportModalComponent {
  protected readonly i18n = inject(I18nService);
  private readonly uiState = inject(UiStateService);
  private readonly booksService = inject(BooksService);
  private readonly ereaderImport = inject(EreaderImportService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  readonly dialogPanelRef = viewChild<ElementRef<HTMLElement>>('dialogPanel');
  readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly closed = output<void>();
  readonly importCompleted = output<EreaderImportCommitResult>();

  protected readonly alertCircleIcon = LucideAlertCircle;
  protected readonly bookOpenIcon = LucideBookOpen;
  protected readonly checkCircleIcon = LucideCheckCircle2;
  protected readonly loaderIcon = LucideLoader2;
  protected readonly shieldCheckIcon = LucideShieldCheck;
  protected readonly uploadIcon = LucideUpload;
  protected readonly xIcon = LucideX;

  readonly step = signal<EreaderImportStep>('upload');
  readonly isDragging = signal(false);
  readonly isParsing = signal(false);
  readonly parsingFileName = signal('');
  readonly parsingIsSqlite = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly preview = signal<EreaderImportPreview | null>(null);
  readonly nonRegressiveProgress = signal(true);
  readonly isCommitting = signal(false);
  readonly commitResult = signal<EreaderImportCommitResult | null>(null);
  readonly rowSelections = signal<Record<string, string>>({});

  readonly summaryStats = computed(() => {
    const current = this.preview();
    if (!current) {
      return {
        detectedBooks: 0,
        newAnnotations: 0,
        duplicateAnnotations: 0,
        matchedBooks: 0,
        activeBooks: 0,
      };
    }

    const selections = this.rowSelections();
    let newAnnotations = 0;
    let duplicateAnnotations = 0;
    let matchedBooks = 0;
    let activeBooks = 0;

    for (const item of current.items) {
      if (item.match) {
        matchedBooks++;
      }
      const value = selections[item.id] ?? this.defaultSelectionFor(item);
      if (value === SKIP_VALUE) {
        continue;
      }
      activeBooks++;
      if (value === CREATE_VALUE) {
        newAnnotations += item.imported.annotations.length;
      } else {
        newAnnotations += item.newAnnotations.length;
        duplicateAnnotations += item.duplicateAnnotationCount;
      }
    }

    return {
      detectedBooks: current.items.length,
      newAnnotations,
      duplicateAnnotations,
      matchedBooks,
      activeBooks,
    };
  });

  readonly canCommit = computed(() => {
    if (this.isCommitting() || this.isParsing()) return false;
    return this.summaryStats().activeBooks > 0;
  });

  constructor() {
    this.uiState.acquireScrollLock();
    queueMicrotask(() => {
      this.dialogPanelRef()?.nativeElement.focus();
    });
    this.destroyRef.onDestroy(() => {
      this.ereaderImport.cancelActiveParsing();
      this.uiState.releaseScrollLock();
    });
  }

  onEscapeKey(event: Event): void {
    if (this.isCommitting()) return;
    event.preventDefault();
    this.close();
  }

  onBackdropClick(): void {
    if (this.isCommitting()) return;
    this.close();
  }

  close(): void {
    this.ereaderImport.cancelActiveParsing();
    this.closeController.close(() => this.closed.emit());
  }

  openFilePicker(): void {
    if (this.isParsing()) return;
    this.fileInputRef()?.nativeElement.click();
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.isParsing()) {
      this.isDragging.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDragging.set(false);
    if (this.isParsing()) return;
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      await this.processFiles(Array.from(files));
    }
  }

  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length === 0) return;
    await this.processFiles(files);
  }

  async processFiles(files: readonly File[]): Promise<void> {
    this.errorMessage.set(null);
    if (files.length === 0) {
      this.errorMessage.set(this.i18n.t().settings.ereaderImport.errorNoFilesSelected);
      return;
    }

    this.isParsing.set(true);
    this.parsingFileName.set(files[0].name);
    this.parsingIsSqlite.set(false);

    try {
      const result = await this.ereaderImport.parseFiles(files, (progress) => {
        this.parsingFileName.set(progress.fileName);
        this.parsingIsSqlite.set(progress.isSqlite);
      });

      const initialSelections: Record<string, string> = {};
      for (const item of result.items) {
        initialSelections[item.id] = this.defaultSelectionFor(item);
      }

      this.preview.set(result);
      this.rowSelections.set(initialSelections);
      this.nonRegressiveProgress.set(true);
      this.step.set('preview');
    } catch (err: unknown) {
      this.errorMessage.set(this.mapErrorMessage(err));
    } finally {
      this.isParsing.set(false);
      this.parsingFileName.set('');
      this.parsingIsSqlite.set(false);
    }
  }

  getRowSelection(item: EreaderImportPreviewItem): string {
    return this.rowSelections()[item.id] ?? this.defaultSelectionFor(item);
  }

  setRowSelection(itemId: string, value: string): void {
    this.rowSelections.update((current) => ({ ...current, [itemId]: value }));
  }

  getActionOptions(item: EreaderImportPreviewItem): UiSelectOption[] {
    const copy = this.i18n.t().settings.ereaderImport;
    const options: UiSelectOption[] = [];

    if (item.match) {
      options.push({
        value: `${LINK_VALUE_PREFIX}${item.match.bookId}`,
        label: copy.actionLinkPrefix.replace('{title}', item.match.title),
      });
    }

    options.push({
      value: CREATE_VALUE,
      label: copy.actionCreateNew,
    });
    options.push({
      value: SKIP_VALUE,
      label: copy.actionSkip,
    });

    const otherBooks = this.booksService.books().filter((book) => book.id !== item.match?.bookId);

    for (const book of otherBooks) {
      options.push({
        value: `${LINK_VALUE_PREFIX}${book.id}`,
        label: copy.actionLinkPrefix.replace('{title}', book.title),
        group: copy.colBook,
      });
    }

    return options;
  }

  formatProgress(item: EreaderImportPreviewItem): string {
    if (item.imported.percentFinished !== undefined) {
      return `${Math.round(item.imported.percentFinished * 100)}%`;
    }
    if (
      item.imported.currentPage !== undefined &&
      item.imported.totalPages !== undefined &&
      item.imported.totalPages > 0
    ) {
      return `${Math.round((item.imported.currentPage / item.imported.totalPages) * 100)}%`;
    }
    if (item.imported.currentPage !== undefined) {
      return `p. ${item.imported.currentPage}`;
    }
    return this.i18n.t().settings.ereaderImport.progressUnknown;
  }

  toggleNonRegressive(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.nonRegressiveProgress.set(target.checked);
  }

  backToUpload(): void {
    this.errorMessage.set(null);
    this.preview.set(null);
    this.rowSelections.set({});
    this.commitResult.set(null);
    this.step.set('upload');
  }

  async commit(): Promise<void> {
    const currentPreview = this.preview();
    if (!currentPreview || this.isCommitting()) return;

    this.errorMessage.set(null);
    this.isCommitting.set(true);

    const overrides = new Map<string, EreaderRowOverride>();
    const selections = this.rowSelections();

    for (const item of currentPreview.items) {
      const value = selections[item.id] ?? this.defaultSelectionFor(item);
      if (value === SKIP_VALUE) {
        overrides.set(item.id, { action: 'skip' });
      } else if (value === CREATE_VALUE) {
        overrides.set(item.id, { action: 'create' });
      } else if (value.startsWith(LINK_VALUE_PREFIX)) {
        overrides.set(item.id, {
          action: 'link',
          targetBookId: value.slice(LINK_VALUE_PREFIX.length),
        });
      }
    }

    try {
      const result = await this.ereaderImport.commitImport(currentPreview, overrides, {
        nonRegressiveProgress: this.nonRegressiveProgress(),
      });
      this.commitResult.set(result);
      this.step.set('done');
      this.importCompleted.emit(result);
    } catch {
      this.errorMessage.set(this.i18n.t().settings.ereaderImport.errorCommitFailed);
    } finally {
      this.isCommitting.set(false);
    }
  }

  private defaultSelectionFor(item: EreaderImportPreviewItem): string {
    return item.match ? `${LINK_VALUE_PREFIX}${item.match.bookId}` : CREATE_VALUE;
  }

  private mapErrorMessage(err: unknown): string {
    const copy = this.i18n.t().settings.ereaderImport;
    if (err instanceof EreaderImportError) {
      switch (err.code) {
        case 'file-too-large':
          return copy.errorFileTooLarge;
        case 'invalid-sqlite-header':
          return copy.errorInvalidSqlite;
        case 'malformed-input':
          return copy.errorMalformedInput;
        case 'nesting-limit-exceeded':
          return copy.errorNestingLimit;
        case 'unsupported-schema':
          return copy.errorUnsupportedSchema;
        case 'worker-error':
        default:
          return copy.errorGeneric;
      }
    }
    return copy.errorGeneric;
  }
}
