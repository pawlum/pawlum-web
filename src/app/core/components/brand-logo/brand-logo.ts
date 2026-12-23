import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { APP_BRAND_NAME } from '../../config/brand.config';
import { ThemeService } from '../../services/theme.service';

export type BrandLogoVariant = 'auto' | 'color' | 'mono';

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex items-center gap-2.5 select-none shrink-0',
  },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.data-brand-variant]="resolvedVariant()"
      [attr.aria-hidden]="showWordmark() ? 'true' : null"
      [attr.role]="showWordmark() ? null : 'img'"
      [attr.aria-label]="showWordmark() ? null : brandName"
      class="shrink-0 rounded-[25%] shadow-xs ring-1 ring-black/10 dark:ring-white/15"
    >
      @if (resolvedVariant() === 'mono') {
        <!-- High-contrast monochrome Atelier / Ink & Paper variant -->
        <rect width="64" height="64" rx="16" fill="var(--text-primary, #111110)" />
        <path
          d="M17.5 28L15.2 13.4C15 11.7 16.7 10.6 18.1 11.6L27.5 18.4Z"
          fill="var(--surface-card, #ffffff)"
        />
        <path
          d="M46.5 28L48.8 13.4C49 11.7 47.3 10.6 45.9 11.6L36.5 18.4Z"
          fill="var(--surface-card, #ffffff)"
        />
        <path
          d="M19.2 22.8L17.9 14.8L24.2 19.2Z"
          fill="var(--text-muted, #767671)"
          opacity="0.45"
        />
        <path
          d="M44.8 22.8L46.1 14.8L39.8 19.2Z"
          fill="var(--text-muted, #767671)"
          opacity="0.45"
        />
        <ellipse cx="32" cy="27.2" rx="15.8" ry="12.2" fill="var(--surface-card, #ffffff)" />
        <path
          d="M32 15.6V20.5"
          stroke="var(--text-primary, #111110)"
          stroke-width="2.4"
          stroke-linecap="round"
        />
        <path
          d="M26.2 16.7L27.2 20.6"
          stroke="var(--text-primary, #111110)"
          stroke-width="2"
          stroke-linecap="round"
        />
        <path
          d="M37.8 16.7L36.8 20.6"
          stroke="var(--text-primary, #111110)"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="25.5" cy="26.8" r="2.5" fill="var(--text-primary, #111110)" />
        <circle cx="38.5" cy="26.8" r="2.5" fill="var(--text-primary, #111110)" />
        <circle cx="26.4" cy="25.9" r="0.85" fill="var(--surface-card, #ffffff)" />
        <circle cx="39.4" cy="25.9" r="0.85" fill="var(--surface-card, #ffffff)" />
        <path d="M30.2 29.4H33.8L32 31.4Z" fill="var(--text-primary, #111110)" />
        <path
          d="M28.4 32.4C29.6 33.8 31.2 33.8 32 32.4C32.8 33.8 34.4 33.8 35.6 32.4"
          stroke="var(--text-primary, #111110)"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M8.5 39.2C16.5 37 25 38.4 32 42.4C39 38.4 47.5 37 55.5 39.2L53.6 52.8C46 51 38.2 52.2 32 55.6C25.8 52.2 18 51 10.4 52.8Z"
          fill="var(--text-muted, #767671)"
        />
        <path
          d="M11.6 35.8C19 34 26 35.8 32 39.8V51.4C26 48 18.8 46.8 11.6 48.2Z"
          fill="var(--surface-card, #ffffff)"
        />
        <path
          d="M52.4 35.8C45 34 38 35.8 32 39.8V51.4C38 48 45.2 46.8 52.4 48.2Z"
          fill="var(--surface-subtle, #f1f1ef)"
        />
        <path
          d="M32 39.8V51.8"
          stroke="var(--text-muted, #767671)"
          stroke-width="1.4"
          stroke-linecap="round"
        />
        <path
          d="M16 42.5L27.5 44"
          stroke="var(--text-muted, #767671)"
          stroke-width="1.8"
          stroke-linecap="round"
          opacity="0.65"
        />
        <path
          d="M36.5 44L48 42.5"
          stroke="var(--text-muted, #767671)"
          stroke-width="1.8"
          stroke-linecap="round"
          opacity="0.65"
        />
        <ellipse
          cx="19"
          cy="36.2"
          rx="4.8"
          ry="3.4"
          transform="rotate(-10 19 36.2)"
          fill="var(--surface-card, #ffffff)"
          stroke="var(--text-primary, #111110)"
          stroke-width="1.2"
        />
        <ellipse
          cx="45"
          cy="36.2"
          rx="4.8"
          ry="3.4"
          transform="rotate(10 45 36.2)"
          fill="var(--surface-card, #ffffff)"
          stroke="var(--text-primary, #111110)"
          stroke-width="1.2"
        />
        <path
          d="M17.2 35.4V37.6M20.2 35V37.2"
          stroke="var(--text-primary, #111110)"
          stroke-width="1.2"
          stroke-linecap="round"
        />
        <path
          d="M43.8 35V37.2M46.8 35.4V37.6"
          stroke="var(--text-primary, #111110)"
          stroke-width="1.2"
          stroke-linecap="round"
        />
      } @else {
        <!-- Warm full-color Pawlum Cat-Reading-Book emblem -->
        <rect width="64" height="64" rx="16" fill="#261d17" />
        <path d="M17.5 28L15.2 13.4C15 11.7 16.7 10.6 18.1 11.6L27.5 18.4Z" fill="#e88c42" />
        <path d="M46.5 28L48.8 13.4C49 11.7 47.3 10.6 45.9 11.6L36.5 18.4Z" fill="#e88c42" />
        <path d="M19.2 22.8L17.9 14.8L24.2 19.2Z" fill="#f7c6a3" />
        <path d="M44.8 22.8L46.1 14.8L39.8 19.2Z" fill="#f7c6a3" />
        <ellipse cx="32" cy="27.2" rx="15.8" ry="12.2" fill="#e88c42" />
        <path d="M32 15.6V20.5" stroke="#bf5c1f" stroke-width="2.6" stroke-linecap="round" />
        <path d="M26.2 16.7L27.2 20.6" stroke="#bf5c1f" stroke-width="2.2" stroke-linecap="round" />
        <path d="M37.8 16.7L36.8 20.6" stroke="#bf5c1f" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="25.5" cy="26.8" r="2.5" fill="#261d17" />
        <circle cx="38.5" cy="26.8" r="2.5" fill="#261d17" />
        <circle cx="26.4" cy="25.9" r="0.85" fill="#fffaf0" />
        <circle cx="39.4" cy="25.9" r="0.85" fill="#fffaf0" />
        <path d="M30.2 29.4H33.8L32 31.4Z" fill="#d96846" />
        <path
          d="M28.4 32.4C29.6 33.8 31.2 33.8 32 32.4C32.8 33.8 34.4 33.8 35.6 32.4"
          stroke="#261d17"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <ellipse cx="21.5" cy="30.2" rx="2.6" ry="1.4" fill="#f3a67a" opacity="0.55" />
        <ellipse cx="42.5" cy="30.2" rx="2.6" ry="1.4" fill="#f3a67a" opacity="0.55" />
        <path
          d="M8.5 39.2C16.5 37 25 38.4 32 42.4C39 38.4 47.5 37 55.5 39.2L53.6 52.8C46 51 38.2 52.2 32 55.6C25.8 52.2 18 51 10.4 52.8Z"
          fill="#d96846"
        />
        <path d="M11.6 35.8C19 34 26 35.8 32 39.8V51.4C26 48 18.8 46.8 11.6 48.2Z" fill="#fdf6e9" />
        <path d="M52.4 35.8C45 34 38 35.8 32 39.8V51.4C38 48 45.2 46.8 52.4 48.2Z" fill="#f5ead4" />
        <path d="M32 39.8V51.8" stroke="#c8b398" stroke-width="1.4" stroke-linecap="round" />
        <path d="M16 42.5L27.5 44" stroke="#d5c2a8" stroke-width="1.8" stroke-linecap="round" />
        <path d="M36.5 44L48 42.5" stroke="#c9b498" stroke-width="1.8" stroke-linecap="round" />
        <ellipse
          cx="19"
          cy="36.2"
          rx="4.8"
          ry="3.4"
          transform="rotate(-10 19 36.2)"
          fill="#f2a25d"
        />
        <ellipse
          cx="45"
          cy="36.2"
          rx="4.8"
          ry="3.4"
          transform="rotate(10 45 36.2)"
          fill="#f2a25d"
        />
        <path
          d="M17.2 35.4V37.6M20.2 35V37.2"
          stroke="#bf5c1f"
          stroke-width="1.2"
          stroke-linecap="round"
        />
        <path
          d="M43.8 35V37.2M46.8 35.4V37.6"
          stroke="#bf5c1f"
          stroke-width="1.2"
          stroke-linecap="round"
        />
      }
    </svg>
    @if (showWordmark()) {
      <span class="font-editorial text-lg font-bold tracking-tight text-ink">{{ brandName }}</span>
    }
  `,
})
export class BrandLogoComponent {
  private readonly themeService = inject(ThemeService);

  readonly brandName = APP_BRAND_NAME;
  readonly size = input<number>(32);
  readonly showWordmark = input<boolean>(false);
  readonly variant = input<BrandLogoVariant>('auto');

  protected readonly resolvedVariant = computed<'color' | 'mono'>(() => {
    const requested = this.variant();
    if (requested !== 'auto') {
      return requested;
    }
    return this.themeService.themePack() === 'minimal' ? 'mono' : 'color';
  });
}
