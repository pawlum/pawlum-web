import { parseAppPreferences } from '../schemas/app-preferences.schema';
import {
  DEFAULT_THEME_PACK,
  getThemePackDefinition,
  isThemePackId,
  THEME_PACK_IDS,
  THEME_PACK_REGISTRY,
} from './theme-pack.model';

describe('theme-pack.model', () => {
  it('registers unique theme pack ids matching THEME_PACK_IDS', () => {
    const ids = THEME_PACK_REGISTRY.map((pack) => pack.id);
    expect(new Set(ids).size).toBe(THEME_PACK_REGISTRY.length);
    expect(ids).toEqual([...THEME_PACK_IDS]);
  });

  it('declares required preview swatches and font pairings for every pack', () => {
    for (const pack of THEME_PACK_REGISTRY) {
      expect(pack.previewSwatches.light).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pack.previewSwatches.dark).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pack.previewSwatches.amoled).toBe('#000000');
      expect(pack.previewSwatches.cardLight).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pack.previewSwatches.cardDark).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pack.previewSwatches.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pack.fontPairing.sans.length).toBeGreaterThan(0);
      expect(pack.fontPairing.editorial.length).toBeGreaterThan(0);
      expect(pack.fontPairing.mono.length).toBeGreaterThan(0);
    }
  });

  it('validates theme pack ids and resolves definitions safely', () => {
    expect(isThemePackId('editorial')).toBe(true);
    expect(isThemePackId('minimal')).toBe(true);
    expect(isThemePackId('feline')).toBe(true);
    expect(isThemePackId('unknown')).toBe(false);
    expect(isThemePackId(null)).toBe(false);
    expect(getThemePackDefinition('feline').defaultAccent).toBe('amber');
  });

  it('defaults and falls back themePack cleanly in AppPreferences Zod schema', () => {
    expect(DEFAULT_THEME_PACK).toBe('feline');
    expect(parseAppPreferences({}).themePack).toBe('feline');
    expect(parseAppPreferences({ themePack: 'minimal' }).themePack).toBe('minimal');
    expect(parseAppPreferences({ themePack: 'editorial' }).themePack).toBe('editorial');
    expect(parseAppPreferences({ themePack: 'invalid-pack' }).themePack).toBe('feline');
  });
});
