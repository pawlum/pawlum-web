import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudiobookChapter } from '@domain/books/models/audiobook.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { AudiobookChaptersDrawerComponent } from './audiobook-chapters-drawer';

describe('AudiobookChaptersDrawerComponent', () => {
  const chapters = signal<AudiobookChapter[]>([
    { id: 'ch-1', title: 'Prologue', startSeconds: 0, endSeconds: 300, trackIndex: 0 },
    { id: 'ch-2', title: 'Chapter One', startSeconds: 300, endSeconds: 900, trackIndex: 0 },
  ]);
  const jumpToChapter = vi.fn(async (): Promise<void> => undefined);

  beforeEach(async () => {
    jumpToChapter.mockClear();
    await TestBed.configureTestingModule({
      imports: [AudiobookChaptersDrawerComponent],
      providers: [
        {
          provide: AudiobookPlayerService,
          useValue: {
            chapters,
            activeChapterIndex: signal(0),
            totalDurationSeconds: signal(900),
            jumpToChapter,
          },
        },
      ],
    }).compileComponents();
  });

  it('highlights the active chapter, seeks on click, and emits closed', async () => {
    const fixture = TestBed.createComponent(AudiobookChaptersDrawerComponent);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const ch0 = root.querySelector('[data-testid="chapter-item-0"]') as HTMLButtonElement;
    const ch1 = root.querySelector('[data-testid="chapter-item-1"]') as HTMLButtonElement;
    expect(ch0.getAttribute('aria-current')).toBe('true');
    expect(ch1.getAttribute('aria-current')).toBeNull();
    expect(ch1.textContent).toContain('10:00');

    ch1.click();
    await fixture.whenStable();
    expect(jumpToChapter).toHaveBeenCalledWith(1);
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('does not emit after being destroyed while a chapter seek is pending', async () => {
    let finish!: () => void;
    jumpToChapter.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const fixture = TestBed.createComponent(AudiobookChaptersDrawerComponent);
    const emit = vi.spyOn(fixture.componentInstance.closed, 'emit');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="chapter-item-0"]')!
      .click();
    fixture.destroy();
    finish();
    await Promise.resolve();
    expect(emit).not.toHaveBeenCalled();
  });
});
