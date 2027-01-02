import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import {
  AudiobookBundleExtractionResult,
  AudiobookMetadataExtractorService,
} from '../../../services/audiobook-metadata-extractor.service';
import { AudiobookExtractorError } from '../../../utils/audiobook-attach.utils';
import {
  AudiobookAttachConfirmEvent,
  AudiobookAttachModalComponent,
} from './audiobook-attach-modal';

const EXISTING_BOOK: Book = {
  id: 'book-audio-1',
  title: 'Dune',
  author: '',
  totalPages: 412,
  currentPage: 50,
  status: 'reading',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeBundleResult(): AudiobookBundleExtractionResult {
  const file1 = new File([new Uint8Array(100)], '01_intro.mp3', { type: 'audio/mpeg' });
  const file2 = new File([new Uint8Array(200)], '02_chapter.mp3', { type: 'audio/mpeg' });
  return {
    tracks: [
      {
        id: 't-1',
        file: file1,
        format: 'mp3',
        mimeType: 'audio/mpeg',
        title: '01 intro',
        durationSeconds: 60,
        sizeBytes: 100,
        embeddedChapters: [],
      },
      {
        id: 't-2',
        file: file2,
        format: 'mp3',
        mimeType: 'audio/mpeg',
        title: '02 chapter',
        durationSeconds: 120,
        sizeBytes: 200,
        embeddedChapters: [],
      },
    ],
    extracted: {
      format: 'mp3',
      title: 'Dune Audio',
      author: 'Frank Herbert',
      narrator: 'Scott Brick',
      publicationYear: 1965,
      durationSeconds: 180,
      chapters: [
        { id: 'ch-1', title: '01 intro', startSeconds: 0, endSeconds: 60, trackIndex: 0 },
        { id: 'ch-2', title: '02 chapter', startSeconds: 60, endSeconds: 180, trackIndex: 1 },
      ],
      hasEmbeddedChapters: false,
    },
  };
}

function mockStorageEstimate(usage: number, quota: number): void {
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: { estimate: vi.fn().mockResolvedValue({ usage, quota }) },
  });
}

describe('AudiobookAttachModalComponent', () => {
  let fixture: ComponentFixture<AudiobookAttachModalComponent>;
  let component: AudiobookAttachModalComponent;
  let extractSpy: ReturnType<typeof vi.fn>;
  const originalStorageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage');

  beforeEach(async () => {
    extractSpy = vi.fn().mockResolvedValue(makeBundleResult());
    mockStorageEstimate(100, 100_000_000);

    await TestBed.configureTestingModule({
      imports: [AudiobookAttachModalComponent],
      providers: [
        { provide: AudiobookMetadataExtractorService, useValue: { extractBundle: extractSpy } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AudiobookAttachModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('existingBook', EXISTING_BOOK);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalStorageDescriptor) {
      Object.defineProperty(navigator, 'storage', originalStorageDescriptor);
    }
  });

  it('renders accessible file input with id and name', () => {
    const fileInput = fixture.nativeElement.querySelector(
      '#audiobook-attach-file-input'
    ) as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    expect(fileInput.name).toBe('audiobookFiles');
    expect(fileInput.multiple).toBe(true);
  });

  it('extracts multi-track bundle, defaults empty merge fields, reorders tracks, and emits confirmed', async () => {
    const emitted: AudiobookAttachConfirmEvent[] = [];
    component.confirmed.subscribe((ev) => emitted.push(ev));

    await component.processFiles([
      new File([new Uint8Array(100)], '01_intro.mp3', { type: 'audio/mpeg' }),
      new File([new Uint8Array(200)], '02_chapter.mp3', { type: 'audio/mpeg' }),
    ]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-summary-card"]')
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-quota-meter"]')
    ).toBeTruthy();

    // Author is empty on EXISTING_BOOK -> checked by default; title is non-empty -> unchecked
    const authorCb = fixture.nativeElement.querySelector(
      '#audiobook-merge-field-author'
    ) as HTMLInputElement;
    const titleCb = fixture.nativeElement.querySelector(
      '#audiobook-merge-field-title'
    ) as HTMLInputElement;
    expect(authorCb.checked).toBe(true);
    expect(titleCb.checked).toBe(false);

    // Move track 0 down
    const downBtn = fixture.nativeElement.querySelector(
      '[data-testid="audiobook-track-down-0"]'
    ) as HTMLButtonElement;
    downBtn.click();
    fixture.detectChanges();

    // Edit narrator
    const narratorInput = fixture.nativeElement.querySelector(
      '#audiobook-narrator-input'
    ) as HTMLInputElement;
    narratorInput.value = 'Simon Vance';
    narratorInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // Confirm
    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="audiobook-attach-confirm"]'
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(false);
    confirmBtn.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].tracks.map((t) => t.title)).toEqual(['02 chapter', '01 intro']);
    expect(emitted[0].narrator).toBe('Simon Vance');
    expect(emitted[0].selectedFields).toContain('author');
    expect(emitted[0].selectedFields).not.toContain('title');
  });

  it('blocks confirm when storage quota is exceeded', async () => {
    mockStorageEstimate(950, 1000);

    await component.processFiles([
      new File([new Uint8Array(100)], 'a.mp3', { type: 'audio/mpeg' }),
    ]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-quota-exceeded"]')
    ).toBeTruthy();
    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="audiobook-attach-confirm"]'
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
  });

  it('shows error banner on unsupported format', async () => {
    extractSpy.mockRejectedValueOnce(new AudiobookExtractorError('UNSUPPORTED_FORMAT', 'nope'));
    await component.processFiles([new File(['x'], 'bad.pdf', { type: 'application/pdf' })]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-error-banner"]')
    ).toBeTruthy();
  });
});
