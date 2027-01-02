import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudiobookBookmark } from '@domain/books/models/audiobook.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { AudiobookBookmarksDrawerComponent } from './audiobook-bookmarks-drawer';

describe('AudiobookBookmarksDrawerComponent', () => {
  const bookmarks = signal<AudiobookBookmark[]>([
    {
      id: 'bm-1',
      positionSeconds: 185,
      trackIndex: 0,
      label: 'Key clue',
      note: 'Check map',
      createdAt: '2026-12-25T10:00:00.000Z',
    },
  ]);
  const addBookmark = vi.fn(async () => null);
  const removeBookmark = vi.fn(async () => true);
  const jumpToBookmark = vi.fn(async () => true);

  beforeEach(async () => {
    addBookmark.mockClear();
    removeBookmark.mockClear();
    jumpToBookmark.mockClear();

    await TestBed.configureTestingModule({
      imports: [AudiobookBookmarksDrawerComponent],
      providers: [
        {
          provide: AudiobookPlayerService,
          useValue: {
            bookmarks,
            currentGlobalSeconds: signal(420),
            addBookmark,
            removeBookmark,
            jumpToBookmark,
          },
        },
      ],
    }).compileComponents();
  });

  it('adds a bookmark, jumps to an existing bookmark, and deletes a bookmark', async () => {
    const fixture = TestBed.createComponent(AudiobookBookmarksDrawerComponent);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const labelInput = root.querySelector('#audiobook-bookmark-label') as HTMLInputElement;
    const noteInput = root.querySelector('#audiobook-bookmark-note') as HTMLTextAreaElement;
    labelInput.value = 'Great quote';
    labelInput.dispatchEvent(new Event('input'));
    noteInput.value = 'Re-listen later';
    noteInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn = root.querySelector(
      '[data-testid="bookmark-add-submit-btn"]'
    ) as HTMLButtonElement;
    submitBtn.click();
    await fixture.whenStable();
    expect(addBookmark).toHaveBeenCalledWith('Great quote', 'Re-listen later');

    const deleteBtn = root.querySelector(
      '[data-testid="bookmark-delete-bm-1"]'
    ) as HTMLButtonElement;
    deleteBtn.click();
    await fixture.whenStable();
    expect(removeBookmark).toHaveBeenCalledWith('bm-1');

    const jumpBtn = root.querySelector('[data-testid="bookmark-jump-bm-1"]') as HTMLButtonElement;
    jumpBtn.click();
    await fixture.whenStable();
    expect(jumpToBookmark).toHaveBeenCalledWith('bm-1');
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('does not emit after being destroyed while a bookmark seek is pending', async () => {
    let finish!: (value: boolean) => void;
    jumpToBookmark.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    );
    const fixture = TestBed.createComponent(AudiobookBookmarksDrawerComponent);
    const emit = vi.spyOn(fixture.componentInstance.closed, 'emit');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="bookmark-jump-bm-1"]')!
      .click();
    fixture.destroy();
    finish(true);
    await Promise.resolve();
    expect(emit).not.toHaveBeenCalled();
  });
});
