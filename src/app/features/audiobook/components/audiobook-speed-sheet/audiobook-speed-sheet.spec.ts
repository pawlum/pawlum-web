import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { AudiobookSpeedSheetComponent } from './audiobook-speed-sheet';

describe('AudiobookSpeedSheetComponent', () => {
  const playbackRate = signal(1.0);
  const setPlaybackRate = vi.fn((rate: number) => playbackRate.set(rate));

  beforeEach(async () => {
    playbackRate.set(1.0);
    setPlaybackRate.mockClear();

    await TestBed.configureTestingModule({
      imports: [AudiobookSpeedSheetComponent],
      providers: [
        {
          provide: AudiobookPlayerService,
          useValue: {
            playbackRate,
            setPlaybackRate,
          },
        },
      ],
    }).compileComponents();
  });

  it('selects speed presets, adjusts via range slider, and resets to 1.0x', () => {
    const fixture = TestBed.createComponent(AudiobookSpeedSheetComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    (root.querySelector('[data-testid="speed-preset-1.5"]') as HTMLButtonElement).click();
    expect(setPlaybackRate).toHaveBeenCalledWith(1.5);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="speed-current-value"]')?.textContent).toContain(
      '1.5×'
    );

    const slider = root.querySelector('#audiobook-speed-slider') as HTMLInputElement;
    slider.value = '2.35';
    slider.dispatchEvent(new Event('input'));
    expect(setPlaybackRate).toHaveBeenCalledWith(2.35);

    (root.querySelector('[data-testid="speed-reset-btn"]') as HTMLButtonElement).click();
    expect(setPlaybackRate).toHaveBeenCalledWith(1.0);
  });
});
