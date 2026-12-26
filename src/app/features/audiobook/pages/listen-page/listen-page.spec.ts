import { signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookstackTitleStrategy } from '@core/routing/bookstack-title.strategy';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { CoverColorService } from '@core/services/cover-color.service';
import { ThemeService } from '@core/services/theme.service';
import type {
  AudiobookBookmark,
  AudiobookChapter,
  AudiobookTrackInfo,
} from '@domain/books/models/audiobook.model';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import {
  DEFAULT_SLEEP_TIMER_STATE,
  type AudiobookFormatSyncPrompt,
  type AudiobookPlayerError,
  type SleepTimerState,
} from '@features/audiobook/models/audiobook-player.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { ListenPageComponent } from './listen-page';

function createPlayerMock() {
  return {
    activeBookId: signal<string | null>('book-1'),
    activeBookTitle: signal('The Hobbit'),
    activeBookAuthor: signal('J. R. R. Tolkien'),
    activeBookSagaName: signal<string | undefined>('Middle-earth'),
    activeNarrator: signal<string | undefined>('Andy Serkis'),
    activeCoverUrl: signal(''),
    hasActiveBook: signal(true),
    isPlaying: signal(false),
    isMuted: signal(false),
    error: signal<AudiobookPlayerError | null>(null),
    chapters: signal<AudiobookChapter[]>([
      {
        id: 'ch-1',
        title: 'An Unexpected Party',
        startSeconds: 0,
        endSeconds: 1200,
        trackIndex: 0,
      },
      { id: 'ch-2', title: 'Roast Mutton', startSeconds: 1200, endSeconds: 2400, trackIndex: 0 },
    ]),
    bookmarks: signal<AudiobookBookmark[]>([]),
    tracks: signal<AudiobookTrackInfo[]>([
      {
        id: 't1',
        bookId: 'book-1',
        trackIndex: 0,
        title: 'Track 1',
        fileName: 'track1.mp3',
        mimeType: 'audio/mpeg',
        format: 'mp3',
        durationSeconds: 2400,
        sizeBytes: 1024,
        uploadedAt: '2026-12-25T10:00:00.000Z',
      },
    ]),
    activeTrack: signal<AudiobookTrackInfo | null>(null),
    activeChapter: signal<AudiobookChapter | null>({
      id: 'ch-1',
      title: 'An Unexpected Party',
      startSeconds: 0,
      endSeconds: 1200,
      trackIndex: 0,
    }),
    activeChapterIndex: signal(0),
    currentTrackIndex: signal(0),
    currentGlobalSeconds: signal(300),
    totalDurationSeconds: signal(2400),
    remainingBookSeconds: signal(2100),
    playbackRate: signal(1.25),
    sleepTimer: signal<SleepTimerState>({ ...DEFAULT_SLEEP_TIMER_STATE }),
    formatSyncPrompt: signal<AudiobookFormatSyncPrompt | null>(null),
    previousPositionSeconds: signal<number | null>(null),
    hasPreviousChapter: signal(false),
    hasNextChapter: signal(true),
    hasPreviousTrack: signal(false),
    hasNextTrack: signal(false),
    loadBook: vi.fn(async () => true),
    togglePlay: vi.fn(async () => undefined),
    skipBackward: vi.fn(async () => undefined),
    skipForward: vi.fn(async () => undefined),
    previousChapter: vi.fn(async () => undefined),
    nextChapter: vi.fn(async () => undefined),
    previousTrack: vi.fn(async () => undefined),
    nextTrack: vi.fn(async () => undefined),
    seekToGlobalSeconds: vi.fn(async () => undefined),
    jumpToChapter: vi.fn(async () => undefined),
    addBookmark: vi.fn(async () => null),
    removeBookmark: vi.fn(async () => true),
    jumpToBookmark: vi.fn(async () => true),
    setPlaybackRate: vi.fn(),
    toggleMute: vi.fn(),
    startSleepTimer: vi.fn(),
    startEndOfChapterSleepTimer: vi.fn(),
    cancelSleepTimer: vi.fn(),
    syncFromReferencePosition: vi.fn(async () => undefined),
    dismissFormatSyncPrompt: vi.fn(),
    revertToPreviousPosition: vi.fn(async () => undefined),
    dismissPreviousPosition: vi.fn(),
  };
}

describe('ListenPageComponent', () => {
  let playerMock: ReturnType<typeof createPlayerMock>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let titleStrategyMock: { setDynamicTitlePrefix: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    playerMock = createPlayerMock();
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: 'book-1' }));
    routerMock = { navigate: vi.fn(async () => true) };
    titleStrategyMock = { setDynamicTitlePrefix: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ListenPageComponent],
      providers: [
        { provide: AudiobookPlayerService, useValue: playerMock },
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: Router, useValue: routerMock },
        { provide: BookstackTitleStrategy, useValue: titleStrategyMock },
        {
          provide: BooksService,
          useValue: {
            books: signal<Book[]>([
              {
                id: 'book-1',
                title: 'The Hobbit',
                author: 'J. R. R. Tolkien',
                totalPages: 310,
                currentPage: 0,
                status: 'reading',
                createdAt: '2026-12-01T00:00:00.000Z',
                updatedAt: '2026-12-01T00:00:00.000Z',
              },
            ]),
          },
        },
        {
          provide: CoverColorService,
          useValue: { getTint: vi.fn(() => 'rgb(180, 120, 60)') },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            audiobookSkipBackwardSeconds: signal(15),
            audiobookSkipForwardSeconds: signal(30),
          },
        },
        {
          provide: ThemeService,
          useValue: { themePack: signal('feline') },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();
  });

  it('renders book metadata, feline yarn scrubber, ambient tint, and transport controls', async () => {
    const fixture = TestBed.createComponent(ListenPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const container = root.querySelector('[data-testid="listen-page"]') as HTMLElement;
    expect(container.getAttribute('data-book-tint-active')).toBe('true');
    expect(root.querySelector('[data-testid="listen-book-title"]')?.textContent).toContain(
      'The Hobbit'
    );
    expect(root.textContent).toContain('Andy Serkis');
    expect(root.querySelector('[data-testid="listen-active-chapter"]')?.textContent).toContain(
      'An Unexpected Party'
    );
    const yarnBall = root.querySelector('[data-testid="listen-yarn-ball"]') as HTMLElement;
    expect(yarnBall).not.toBeNull();
    expect(yarnBall.style.left).toContain('12.5%');
    const yarnSvg = yarnBall.querySelector('svg.feline-yarn-ball-svg') as SVGElement;
    expect(yarnSvg).not.toBeNull();
    expect(yarnSvg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(yarnSvg.style.transform).toBe('rotate(45deg)');
    expect(root.querySelector('[data-testid="listen-elapsed-time"]')?.textContent).toContain(
      '5:00'
    );
    expect(root.querySelector('[data-testid="listen-speed-btn"]')?.textContent).toContain('1.25×');
    expect(titleStrategyMock.setDynamicTitlePrefix).toHaveBeenCalledWith('The Hobbit');

    (root.querySelector('[data-testid="listen-play-pause-btn"]') as HTMLButtonElement).click();
    expect(playerMock.togglePlay).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="listen-skip-back-btn"]') as HTMLButtonElement).click();
    expect(playerMock.skipBackward).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="listen-skip-forward-btn"]') as HTMLButtonElement).click();
    expect(playerMock.skipForward).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="listen-next-chapter-btn"]') as HTMLButtonElement).click();
    expect(playerMock.nextChapter).toHaveBeenCalledTimes(1);
  });

  it('handles keyboard shortcuts (Space, ArrowLeft, ArrowRight, Escape) and ignores editable inputs', async () => {
    const fixture = TestBed.createComponent(ListenPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    expect(playerMock.togglePlay).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(playerMock.skipBackward).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(playerMock.skipForward).toHaveBeenCalledTimes(1);

    const scrubber = fixture.nativeElement.querySelector('#listen-scrubber') as HTMLInputElement;
    scrubber.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    expect(playerMock.togglePlay).toHaveBeenCalledTimes(1);

    (
      fixture.nativeElement.querySelector(
        '[data-testid="listen-chapters-btn"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-chapters-drawer"]')
    ).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="audiobook-chapters-drawer"]')
    ).toBeNull();
  });

  it('renders 1-click format sync prompt banner when delta > 2% and wires apply/dismiss actions', async () => {
    playerMock.formatSyncPrompt.set({
      source: 'ebook',
      fraction: 0.45,
      percent: 45,
      targetSeconds: 1080,
      currentSeconds: 300,
      currentPercent: 13,
    });

    const fixture = TestBed.createComponent(ListenPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const banner = root.querySelector('[data-testid="listen-format-sync-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('45%');
    expect(banner?.textContent).toContain('18:00');
    expect(banner?.textContent).toContain('5:00');

    (
      root.querySelector('[data-testid="listen-format-sync-apply-btn"]') as HTMLButtonElement
    ).click();
    expect(playerMock.syncFromReferencePosition).toHaveBeenCalledTimes(1);

    (
      root.querySelector('[data-testid="listen-format-sync-dismiss-btn"]') as HTMLButtonElement
    ).click();
    expect(playerMock.dismissFormatSyncPrompt).toHaveBeenCalledTimes(1);
  });

  it('renders rollback pill when previousPositionSeconds is set and wires revert/dismiss', async () => {
    playerMock.previousPositionSeconds.set(305);

    const fixture = TestBed.createComponent(ListenPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const revertBtn = root.querySelector(
      '[data-testid="listen-revert-sync-btn"]'
    ) as HTMLButtonElement;
    expect(revertBtn).not.toBeNull();
    expect(revertBtn.textContent).toContain('5:05');
    revertBtn.click();
    expect(playerMock.revertToPreviousPosition).toHaveBeenCalledTimes(1);

    (
      root.querySelector('[data-testid="listen-revert-sync-dismiss-btn"]') as HTMLButtonElement
    ).click();
    expect(playerMock.dismissPreviousPosition).toHaveBeenCalledTimes(1);
  });

  it('renders error state when audiobook cannot be loaded and navigates back to library', async () => {
    playerMock.activeBookId.set(null);
    playerMock.hasActiveBook.set(false);
    playerMock.loadBook.mockResolvedValue(false);
    playerMock.error.set({ code: 'NOT_FOUND', message: 'Not found' });

    const fixture = TestBed.createComponent(ListenPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="listen-error-state"]')).not.toBeNull();
    (root.querySelector('[data-testid="listen-error-back-btn"]') as HTMLButtonElement).click();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/books']);
  });
});
