import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { APP_BRAND_NAME } from '../config/brand.config';
import { ShellI18n } from '../i18n/domains/shell.i18n';
import { I18nService } from '../i18n/i18n.service';

export type RouteTitleKey = keyof ShellI18n['routeTitles'];

const VALID_ROUTE_TITLE_KEYS: ReadonlySet<string> = new Set<RouteTitleKey>([
  'dashboard',
  'books',
  'series',
  'stats',
  'explore',
  'settings',
  'about',
  'reader',
  'listen',
]);

function isRouteTitleKey(value: string | undefined): value is RouteTitleKey {
  return typeof value === 'string' && VALID_ROUTE_TITLE_KEYS.has(value);
}

/**
 * Custom Angular TitleStrategy that resolves localized route titles from `I18nService`
 * and updates `document.title` reactively whenever the active language or reader book changes.
 */
@Injectable({ providedIn: 'root' })
export class BookstackTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nService);

  private readonly activeTitleKey = signal<RouteTitleKey | null>(null);
  private readonly dynamicPrefix = signal<string | null>(null);

  constructor() {
    super();
    effect(() => {
      this.i18n.locale();
      this.applyResolvedTitle();
    });
  }

  override updateTitle(routerState: RouterStateSnapshot): void {
    const rawTitle = this.buildTitle(routerState);
    const nextKey = isRouteTitleKey(rawTitle) ? rawTitle : null;
    this.activeTitleKey.set(nextKey);

    if (nextKey !== 'reader' && nextKey !== 'listen') {
      this.dynamicPrefix.set(null);
    }

    this.applyResolvedTitle();
  }

  /**
   * Sets or clears a dynamic title prefix (e.g., the active book title on `/reader/:id`).
   */
  setDynamicTitlePrefix(prefix: string | null): void {
    const normalized = prefix?.trim() || null;
    if (this.dynamicPrefix() === normalized) {
      return;
    }
    this.dynamicPrefix.set(normalized);
    this.applyResolvedTitle();
  }

  private applyResolvedTitle(): void {
    const key = this.activeTitleKey();
    const customPrefix = this.dynamicPrefix();

    if (customPrefix && (key === 'reader' || key === 'listen')) {
      this.title.setTitle(`${customPrefix} · ${APP_BRAND_NAME}`);
      return;
    }

    if (!key) {
      this.title.setTitle(APP_BRAND_NAME);
      return;
    }

    const localized = this.i18n.t().routeTitles[key];
    this.title.setTitle(localized ? `${localized} · ${APP_BRAND_NAME}` : APP_BRAND_NAME);
  }
}
