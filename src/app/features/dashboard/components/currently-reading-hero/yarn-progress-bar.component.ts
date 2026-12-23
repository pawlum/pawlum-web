import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-yarn-progress-bar',
  standalone: true,
  template: `
    <div
      class="relative flex h-5 w-full items-center"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="clampedProgress()"
      [attr.aria-label]="ariaLabel() || null"
      data-testid="hero-progress-bar"
    >
      <div class="h-3 w-full overflow-hidden rounded-full bg-surface-subtle">
        <div
          class="h-full rounded-full"
          [class]="
            isFeline()
              ? 'feline-yarn-thread'
              : 'bg-accent transition-[width] duration-300 motion-reduce:transition-none'
          "
          [style.width.%]="clampedProgress()"
        ></div>
      </div>

      @if (isFeline()) {
        <span
          class="feline-yarn-ball pointer-events-none absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-xs"
          data-testid="yarn-ball-indicator"
          aria-hidden="true"
          [style.left]="yarnLeft()"
        >
          <svg
            class="feline-yarn-ball-svg h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            [style.transform]="yarnTransform()"
          >
            <circle
              cx="12"
              cy="12"
              r="9.5"
              fill="var(--accent-primary)"
              stroke="var(--surface-card)"
              stroke-width="1.5"
            />
            <path
              d="M5.5 9.2c3.2-1.8 7.5-1.5 11.8.8M4.6 13.8c3.6-2.4 8.6-2.2 13.8.5M8.2 5.4c2.4 3.4 3.3 7.6 2.1 12.6M13.6 4.8c1.6 3.8 1.5 8.1-.6 13.4"
              stroke="rgba(255, 255, 255, 0.58)"
              stroke-width="1.3"
              stroke-linecap="round"
            />
          </svg>
        </span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full',
  },
})
export class YarnProgressBarComponent {
  readonly progress = input<number>(0);
  readonly isFeline = input<boolean>(false);
  readonly ariaLabel = input<string>('');

  protected readonly clampedProgress = computed<number>(() => {
    const raw = this.progress();
    if (!Number.isFinite(raw)) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round(raw)));
  });

  protected readonly yarnLeft = computed<string>(
    () => `clamp(0.625rem, ${this.clampedProgress()}%, calc(100% - 0.625rem))`
  );

  protected readonly yarnTransform = computed<string>(
    () => `rotate(${Math.round(this.clampedProgress() * 3.6)}deg)`
  );
}
