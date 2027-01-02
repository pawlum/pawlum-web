import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SagaVolumeSlot } from '@domain/series/models/series.model';

export const MAX_VISIBLE_SAGA_SEGMENTS = 24;

export interface SagaProgressSegment {
  readonly id: string;
  readonly state: 'completed' | 'reading' | 'pending' | 'missing';
  readonly fillPercent: number;
}

@Component({
  selector: 'app-saga-segmented-progress',
  standalone: true,
  template: `
    <div
      class="relative flex w-full items-center"
      [class]="size() === 'md' ? 'h-5' : 'h-4'"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="clampedProgress()"
      [attr.aria-label]="ariaLabel() || null"
      data-testid="saga-segmented-progress"
    >
      @if (isCapped()) {
        <div
          class="relative w-full overflow-hidden rounded-full bg-surface-subtle"
          [class]="trackHeightClass()"
          data-testid="saga-progress-capped"
        >
          <div
            class="h-full rounded-full"
            [class]="
              isFeline()
                ? 'feline-yarn-thread'
                : 'bg-accent transition-[width] duration-300 motion-reduce:transition-none'
            "
            [style.width.%]="clampedProgress()"
          ></div>
          <div class="pointer-events-none absolute inset-0 flex justify-evenly" aria-hidden="true">
            @for (tick of cappedTicks; track tick) {
              <span class="h-full w-px bg-surface/65"></span>
            }
          </div>
        </div>
      } @else {
        <div class="flex w-full items-center gap-1" [class]="trackHeightClass()">
          @for (segment of segments(); track segment.id) {
            @if (segment.state === 'missing') {
              <span
                class="h-full min-w-[4px] flex-1 rounded-full border border-dashed border-amber-400/80 bg-amber-100/50 dark:bg-amber-950/35"
                data-segment-state="missing"
                aria-hidden="true"
              ></span>
            } @else if (segment.state === 'completed') {
              <span
                class="h-full min-w-[4px] flex-1 rounded-full"
                [class]="isFeline() ? 'feline-yarn-thread' : 'bg-accent'"
                data-segment-state="completed"
                aria-hidden="true"
              ></span>
            } @else if (segment.state === 'reading') {
              <span
                class="relative h-full min-w-[4px] flex-1 overflow-hidden rounded-full bg-surface-subtle"
                data-segment-state="reading"
                aria-hidden="true"
              >
                <span
                  class="block h-full rounded-full"
                  [class]="
                    isFeline()
                      ? 'feline-yarn-thread'
                      : 'bg-accent/80 transition-[width] duration-300 motion-reduce:transition-none'
                  "
                  [style.width.%]="segment.fillPercent"
                ></span>
              </span>
            } @else {
              <span
                class="h-full min-w-[4px] flex-1 rounded-full border border-subtle/60 bg-surface-subtle"
                data-segment-state="pending"
                aria-hidden="true"
              ></span>
            }
          } @empty {
            <span
              class="h-full w-full rounded-full border border-subtle/60 bg-surface-subtle"
              aria-hidden="true"
            ></span>
          }
        </div>
      }

      @if (isFeline()) {
        <span
          class="feline-yarn-ball pointer-events-none absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-xs"
          [class]="size() === 'md' ? 'h-5 w-5' : 'h-4 w-4'"
          data-testid="saga-yarn-ball-indicator"
          aria-hidden="true"
          [style.left]="yarnLeft()"
        >
          <svg
            class="feline-yarn-ball-svg h-full w-full"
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
export class SagaSegmentedProgressComponent {
  readonly slots = input.required<readonly SagaVolumeSlot[]>();
  readonly progressPercent = input<number>(0);
  readonly isFeline = input<boolean>(false);
  readonly size = input<'sm' | 'md'>('sm');
  readonly ariaLabel = input<string>('');

  protected readonly cappedTicks: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

  protected readonly clampedProgress = computed<number>(() => {
    const raw = this.progressPercent();
    if (!Number.isFinite(raw)) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round(raw)));
  });

  protected readonly isCapped = computed<boolean>(
    () => this.slots().length > MAX_VISIBLE_SAGA_SEGMENTS
  );

  protected readonly trackHeightClass = computed<string>(() =>
    this.size() === 'md' ? 'h-2.5' : 'h-2'
  );

  protected readonly segments = computed<readonly SagaProgressSegment[]>(() => {
    const slots = this.slots();
    if (slots.length > MAX_VISIBLE_SAGA_SEGMENTS) {
      return [];
    }
    return slots.map((slot, index) => {
      const volKey = slot.volumeNumber !== null ? `v${slot.volumeNumber}` : `u${index}`;
      if (slot.kind === 'missing' || !slot.book) {
        return {
          id: `missing-${volKey}-${index}`,
          state: 'missing',
          fillPercent: 0,
        };
      }
      const book = slot.book;
      if (book.status === 'completed') {
        return {
          id: `book-${book.id}`,
          state: 'completed',
          fillPercent: 100,
        };
      }
      if (book.status === 'reading') {
        const total = book.totalPages ?? 0;
        const current = book.currentPage ?? 0;
        const pct =
          total > 0 && current >= 0
            ? Math.min(100, Math.max(8, Math.round((current / total) * 100)))
            : 35;
        return {
          id: `book-${book.id}`,
          state: 'reading',
          fillPercent: pct,
        };
      }
      return {
        id: `book-${book.id}`,
        state: 'pending',
        fillPercent: 0,
      };
    });
  });

  protected readonly yarnLeft = computed<string>(
    () => `clamp(0.5rem, ${this.clampedProgress()}%, calc(100% - 0.5rem))`
  );

  protected readonly yarnTransform = computed<string>(
    () => `rotate(${Math.round(this.clampedProgress() * 3.6)}deg)`
  );
}
