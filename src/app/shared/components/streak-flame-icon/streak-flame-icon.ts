import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { StreakTierDescriptor } from '@shared/utils/streak-tier.utils';

@Component({
  selector: 'app-streak-flame-icon',
  standalone: true,
  templateUrl: './streak-flame-icon.html',
  styleUrl: './streak-flame-icon.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 items-center justify-center',
  },
})
export class StreakFlameIconComponent {
  private readonly appPreferences = inject(AppPreferencesService);

  readonly tier = input.required<StreakTierDescriptor>();
  readonly size = input<number>(18);
  readonly animated = input<boolean>(true);

  protected readonly isMotionReduced = computed(
    () => this.appPreferences.reducedMotion() === 'reduce'
  );

  protected readonly shouldAnimate = computed(
    () => this.animated() && this.tier().level > 0 && !this.isMotionReduced()
  );
}
