/**
 * Normalizes a series name into a canonical lookup key by removing diacritics,
 * trimming edges, collapsing repeated whitespace, and lowercasing.
 */
export function normalizeSeriesKey(name: string | null | undefined): string {
  if (!name) {
    return '';
  }
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
