import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SLEEP_TIMER_STATE,
  type SleepTimerState,
} from '@features/audiobook/models/audiobook-player.model';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { AudiobookSleepTimerSheetComponent } from './audiobook-sleep-timer-sheet';

describe('AudiobookSleepTimerSheetComponent', () => {
  const sleepTimer = signal<SleepTimerState>({ ...DEFAULT_SLEEP_TIMER_STATE });
  const startSleepTimer = vi.fn();
  const startEndOfChapterSleepTimer = vi.fn();
  const cancelSleepTimer = vi.fn();

  beforeEach(async () => {
    sleepTimer.set({ ...DEFAULT_SLEEP_TIMER_STATE });
    startSleepTimer.mockClear();
    startEndOfChapterSleepTimer.mockClear();
    cancelSleepTimer.mockClear();

    await TestBed.configureTestingModule({
      imports: [AudiobookSleepTimerSheetComponent],
      providers: [
        {
          provide: AudiobookPlayerService,
          useValue: {
            sleepTimer,
            startSleepTimer,
            startEndOfChapterSleepTimer,
            cancelSleepTimer,
          },
        },
      ],
    }).compileComponents();
  });

  it('starts presets, end-of-chapter, and custom timers with fade-out preference', () => {
    const fixture = TestBed.createComponent(AudiobookSleepTimerSheetComponent);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[data-testid="sleep-preset-30"]') as HTMLButtonElement).click();
    expect(startSleepTimer).toHaveBeenCalledWith(30, true);
    expect(closedSpy).toHaveBeenCalledTimes(1);

    (
      root.querySelector('[data-testid="sleep-preset-end-of-chapter"]') as HTMLButtonElement
    ).click();
    expect(startEndOfChapterSleepTimer).toHaveBeenCalledWith(true);

    const customInput = root.querySelector('#sleep-timer-custom-minutes') as HTMLInputElement;
    customInput.value = '42';
    customInput.dispatchEvent(new Event('input'));
    (root.querySelector('[data-testid="sleep-custom-start-btn"]') as HTMLButtonElement).click();
    expect(startSleepTimer).toHaveBeenCalledWith(42, true);
  });

  it('shows active countdown banner and cancels the sleep timer', () => {
    sleepTimer.set({
      ...DEFAULT_SLEEP_TIMER_STATE,
      mode: 'minutes',
      remainingSeconds: 125,
    });

    const fixture = TestBed.createComponent(AudiobookSleepTimerSheetComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="sleep-timer-active-banner"]')?.textContent).toContain(
      '2:05'
    );
    (root.querySelector('[data-testid="sleep-timer-cancel-btn"]') as HTMLButtonElement).click();
    expect(cancelSleepTimer).toHaveBeenCalledTimes(1);
  });
});
