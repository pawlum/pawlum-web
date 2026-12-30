import { EN_TRANSLATIONS } from './i18n-test-dictionaries';
import { ES_TRANSLATIONS } from './i18n-test-dictionaries';

function collectLeaves(node: unknown, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();
  if (typeof node === 'string') {
    leaves.set(prefix, node);
    return leaves;
  }
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node)) {
      const nextPrefix = prefix ? `${prefix}.${key}` : key;
      for (const [leafKey, leafVal] of collectLeaves(value, nextPrefix)) {
        leaves.set(leafKey, leafVal);
      }
    }
  }
  return leaves;
}

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{[a-zA-Z0-9_]+\}/g);
  return matches ? [...matches].sort() : [];
}

describe('i18n ES/EN parity', () => {
  const esLeaves = collectLeaves(ES_TRANSLATIONS);
  const enLeaves = collectLeaves(EN_TRANSLATIONS);

  it('has 100% recursive key parity between ES_TRANSLATIONS and EN_TRANSLATIONS', () => {
    const esKeys = [...esLeaves.keys()].sort();
    const enKeys = [...enLeaves.keys()].sort();
    expect(esKeys).toEqual(enKeys);
  });

  it('has zero empty string values in both locales', () => {
    const emptyEs = [...esLeaves.entries()].filter(([, v]) => v.trim().length === 0);
    const emptyEn = [...enLeaves.entries()].filter(([, v]) => v.trim().length === 0);
    expect(emptyEs).toEqual([]);
    expect(emptyEn).toEqual([]);
  });

  it('has 100% {placeholder} token parity for every string leaf', () => {
    const mismatches: { key: string; es: string[]; en: string[] }[] = [];
    for (const [key, esVal] of esLeaves.entries()) {
      const enVal = enLeaves.get(key) ?? '';
      const esTokens = extractPlaceholders(esVal);
      const enTokens = extractPlaceholders(enVal);
      if (JSON.stringify(esTokens) !== JSON.stringify(enTokens)) {
        mismatches.push({ key, es: esTokens, en: enTokens });
      }
    }
    expect(mismatches).toEqual([]);
  });
});
