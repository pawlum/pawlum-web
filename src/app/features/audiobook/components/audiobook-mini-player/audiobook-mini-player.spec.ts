import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ThemeService } from '@core/services/theme.service';
import type { AudiobookChapter } from '@domain/books/models/audiobook.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { AudiobookMiniPlayerComponent } from './audiobook-mini-player';

function createPlayerMock() {
  return {
    hasActiveBook: signal(true),
    activeBookId: signal<string | null>('book-1'),
    activeBookTitle: signal('Dune'),
    activeBookAuthor: signal('Frank Herbert'),
    activeCoverUrl: signal(''),
    activeChapter: signal<AudiobookChapter | null>({
      id: 'ch-1',
      title: 'Chapter 1',
      startSeconds: 0,
      endSeconds: 600,
      trackIndex: 0,
    }),
    isPlaying: signal(false),
    progressFraction: signal(0.25),
    remainingBookSeconds: signal(1800),
    getLastPlayedState: vi.fn(() => null),
    loadBook: vi.fn(async () => true),
    togglePlay: vi.fn(async () => undefined),
    skipBackward: vi.fn(async () => undefined),
    closePlayer: vi.fn(),
  };
}

describe('AudiobookMiniPlayerComponent', () => {
  let playerMock: ReturnType<typeof createPlayerMock>;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    playerMock = createPlayerMock();
    routerMock = { navigate: vi.fn(async () => true) };

    await TestBed.configureTestingModule({
      imports: [AudiobookMiniPlayerComponent],
      providers: [
        { provide: AudiobookPlayerService, useValue: playerMock },
        { provide: Router, useValue: routerMock },
        {
          provide: AppPreferencesService,
          useValue: { audiobookSkipBackwardSeconds: signal(15) },
        },
        {
          provide: ThemeService,
          useValue: { themePack: signal('feline') },
        },
      ],
    }).compileComponents();
  });

  it('renders book title, chapter, progress bar, and wires play/skip/expand/close actions', () => {
    const fixture = TestBed.createComponent(AudiobookMiniPlayerComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="audiobook-mini-player"]')).not.toBeNull();
    expect(root.textContent).toContain('Dune');
    expect(root.textContent).toContain('Chapter 1');
    expect(root.textContent).toContain('-30:00');

    const progressBar = root.querySelector(
      '[data-testid="mini-player-progress-bar"]'
    ) as HTMLElement;
    expect(progressBar.style.width).toBe('25%');
    expect(progressBar.className).toContain('feline-yarn-thread');

    (root.querySelector('[data-testid="mini-player-skip-back-btn"]') as HTMLButtonElement).click();
    expect(playerMock.skipBackward).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="mini-player-play-pause-btn"]') as HTMLButtonElement).click();
    expect(playerMock.togglePlay).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="mini-player-expand-btn"]') as HTMLButtonElement).click();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/listen', 'book-1']);

    (root.querySelector('[data-testid="mini-player-close-btn"]') as HTMLButtonElement).click();
    expect(playerMock.closePlayer).toHaveBeenCalledTimes(1);
  });

  it('hydrates the last played session when mounted with no active book and clears stale state on failure', async () => {
    playerMock.hasActiveBook.set(false);
    playerMock.getLastPlayedState.mockReturnValue({
      bookId: 'stale-book',
      positionSeconds: 120,
      playbackRate: 1.0,
      updatedAt: '2026-12-25T10:00:00.000Z',
    } as never);
    playerMock.loadBook.mockResolvedValue(false);

    const fixture = TestBed.createComponent(AudiobookMiniPlayerComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(playerMock.loadBook).toHaveBeenCalledWith('stale-book', false);
    expect(playerMock.closePlayer).toHaveBeenCalledTimes(1);
  });

  it('adapts positioning classes for desktop and mobile dock edges', () => {
    const fixture = TestBed.createComponent(AudiobookMiniPlayerComponent);
    fixture.componentRef.setInput('desktopDockPosition', 'right');
    fixture.componentRef.setInput('mobileDockPosition', 'top');
    fixture.componentRef.setInput('sidebarCollapsed', true);
    fixture.detectChanges();

    const aside = fixture.nativeElement.querySelector(
      '[data-testid="audiobook-mini-player"]'
    ) as HTMLElement;
    expect(aside.className).toContain('md:mr-[var(--sidebar-width)]');
    expect(aside.className).toContain('bottom-[max(1.25rem,env(safe-area-inset-bottom))]');
    expect(aside.style.getPropertyValue('--sidebar-width')).toBe('68px');
  });
});
