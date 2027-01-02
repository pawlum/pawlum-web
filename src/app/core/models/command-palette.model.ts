import { InjectionToken } from '@angular/core';

export type CommandPaletteCategory = 'books' | 'series' | 'routes' | 'settings';

export interface CommandPaletteItem {
  readonly id: string;
  readonly category: CommandPaletteCategory;
  readonly title: string;
  readonly subtitle?: string;
  readonly keywords?: readonly string[];
  readonly route?: string;
  readonly queryParams?: Record<string, string>;
  readonly action?: () => void;
}

export interface CommandPaletteSource {
  getItems(): readonly CommandPaletteItem[];
  preload?(): Promise<void>;
}

export const COMMAND_PALETTE_SOURCES = new InjectionToken<readonly CommandPaletteSource[]>(
  'COMMAND_PALETTE_SOURCES'
);
