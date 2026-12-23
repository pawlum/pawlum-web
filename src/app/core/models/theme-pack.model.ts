export type ThemePackId = 'editorial' | 'minimal' | 'feline';

export type ThemePackTier = 'free' | 'pro';

export type AccentPalette = 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose';

export const ACCENT_PALETTES: readonly AccentPalette[] = [
  'blue',
  'indigo',
  'emerald',
  'amber',
  'rose',
] as const;

export const THEME_PACK_IDS: readonly ThemePackId[] = ['editorial', 'minimal', 'feline'] as const;

export const DEFAULT_THEME_PACK: ThemePackId = 'editorial';

export interface ThemePackPreviewSwatches {
  readonly light: string;
  readonly dark: string;
  readonly amoled: string;
  readonly cardLight: string;
  readonly cardDark: string;
  readonly accent: string;
}

export interface ThemePackFontPairing {
  readonly sans: string;
  readonly editorial: string;
  readonly mono: string;
}

export interface ThemePackDefinition {
  readonly id: ThemePackId;
  readonly tier: ThemePackTier;
  readonly defaultAccent: AccentPalette;
  readonly supportsAmoled: boolean;
  readonly motifVariant: 'none' | 'minimal' | 'feline';
  readonly previewSwatches: ThemePackPreviewSwatches;
  readonly fontPairing: ThemePackFontPairing;
}

export const THEME_PACK_REGISTRY: readonly ThemePackDefinition[] = [
  {
    id: 'editorial',
    tier: 'free',
    defaultAccent: 'blue',
    supportsAmoled: true,
    motifVariant: 'none',
    previewSwatches: {
      light: '#f6f4ef',
      dark: '#111010',
      amoled: '#000000',
      cardLight: '#fcfbf8',
      cardDark: '#1a1817',
      accent: '#2563eb',
    },
    fontPairing: {
      sans: '"Plus Jakarta Sans Variable", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      editorial:
        '"Newsreader Variable", "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif',
      mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
  },
  {
    id: 'minimal',
    tier: 'free',
    defaultAccent: 'indigo',
    supportsAmoled: true,
    motifVariant: 'minimal',
    previewSwatches: {
      light: '#f8f8f7',
      dark: '#0f1011',
      amoled: '#000000',
      cardLight: '#ffffff',
      cardDark: '#161719',
      accent: '#4f46e5',
    },
    fontPairing: {
      sans: '"Instrument Sans Variable", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      editorial: '"Instrument Sans Variable", ui-sans-serif, system-ui, -apple-system, sans-serif',
      mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
  },
  {
    id: 'feline',
    tier: 'free',
    defaultAccent: 'amber',
    supportsAmoled: true,
    motifVariant: 'feline',
    previewSwatches: {
      light: '#faf5eb',
      dark: '#161210',
      amoled: '#000000',
      cardLight: '#fffdf8',
      cardDark: '#211c18',
      accent: '#b45309',
    },
    fontPairing: {
      sans: '"Plus Jakarta Sans Variable", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      editorial:
        '"Fraunces Variable", "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif',
      mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
  },
] as const;

const THEME_PACK_MAP = new Map<ThemePackId, ThemePackDefinition>(
  THEME_PACK_REGISTRY.map((pack) => [pack.id, pack])
);

export function isThemePackId(value: unknown): value is ThemePackId {
  return typeof value === 'string' && THEME_PACK_MAP.has(value as ThemePackId);
}

export function getThemePackDefinition(id: ThemePackId): ThemePackDefinition {
  return THEME_PACK_MAP.get(id) ?? THEME_PACK_REGISTRY[0];
}
