import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
} from '@angular/core';
import { LucideDynamicIcon, LucideGauge, LucideX } from '@core/icons/lucide-icons';
import { MAX_AUDIOBOOK_SPEED, MIN_AUDIOBOOK_SPEED } from '@core/models/app-preferences.model';
import { UiStateService } from '@core/services/ui-state.service';
import { AudiobookPlayerI18nService } from '@features/audiobook/i18n/audiobook-player-i18n.service';
import { AudiobookPlayerService } from '@features/audiobook/services/audiobook-player.service';
import { formatSpeedLabel } from '@features/audiobook/utils/audiobook-playback.utils';

const SPEED_PRESETS: readonly number[] = [0.75, 1.0, 1.25, 1.5, 2.0];

@Component({
  selector: 'app-audiobook-speed-sheet',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './audiobook-speed-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class AudiobookSpeedSheetComponent {
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly player = inject(AudiobookPlayerService);
  protected readonly copy = inject(AudiobookPlayerI18nService);

  readonly closed = output<void>();

  protected readonly GaugeIcon = LucideGauge;
  protected readonly CloseIcon = LucideX;
  protected readonly presets = SPEED_PRESETS;
  protected readonly minSpeed = MIN_AUDIOBOOK_SPEED;
  protected readonly maxSpeed = MAX_AUDIOBOOK_SPEED;

  protected readonly speedLabel = computed(() => formatSpeedLabel(this.player.playbackRate()));

  constructor() {
    this.uiState.acquireScrollLock();
    this.destroyRef.onDestroy(() => this.uiState.releaseScrollLock());
  }

  protected formatPreset(rate: number): string {
    return formatSpeedLabel(rate);
  }

  protected isPresetActive(rate: number): boolean {
    return Math.abs(this.player.playbackRate() - rate) < 0.01;
  }

  protected selectSpeed(rate: number): void {
    this.player.setPlaybackRate(rate);
  }

  protected onSliderInput(event: Event): void {
    const raw = parseFloat((event.target as HTMLInputElement).value);
    if (Number.isFinite(raw)) {
      this.player.setPlaybackRate(raw);
    }
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closed.emit();
  }
}
