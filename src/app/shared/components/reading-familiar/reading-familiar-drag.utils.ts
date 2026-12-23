import * as z from 'zod';

export const FAMILIAR_POSITION_STORAGE_KEY = 'pawlum_familiar_position';
export const FAMILIAR_DRAG_THRESHOLD_PX = 6;
export const FAMILIAR_VIEWPORT_MARGIN_PX = 12;

export const familiarPositionSchema = z.object({
  x: z.number().finite().min(0).max(10000),
  y: z.number().finite().min(0).max(10000),
});

export type FamiliarPosition = z.infer<typeof familiarPositionSchema>;

export interface FamiliarSize {
  width: number;
  height: number;
}

/**
 * Clamps a Reading Familiar's top-left viewport coordinates so the element
 * always remains within the visible viewport safe margins.
 */
export function clampFamiliarPosition(
  pos: FamiliarPosition,
  elementSize: FamiliarSize,
  viewportSize: FamiliarSize,
  margin: number = FAMILIAR_VIEWPORT_MARGIN_PX
): FamiliarPosition {
  const safeMargin = Math.max(0, Number.isFinite(margin) ? margin : FAMILIAR_VIEWPORT_MARGIN_PX);
  const safeElWidth = Math.max(0, Number.isFinite(elementSize.width) ? elementSize.width : 0);
  const safeElHeight = Math.max(0, Number.isFinite(elementSize.height) ? elementSize.height : 0);
  const safeVpWidth = Math.max(0, Number.isFinite(viewportSize.width) ? viewportSize.width : 0);
  const safeVpHeight = Math.max(0, Number.isFinite(viewportSize.height) ? viewportSize.height : 0);

  const maxX = Math.max(safeMargin, safeVpWidth - safeElWidth - safeMargin);
  const maxY = Math.max(safeMargin, safeVpHeight - safeElHeight - safeMargin);

  const rawX = Number.isFinite(pos.x) ? pos.x : safeMargin;
  const rawY = Number.isFinite(pos.y) ? pos.y : safeMargin;

  return {
    x: Math.round(Math.min(Math.max(rawX, safeMargin), maxX)),
    y: Math.round(Math.min(Math.max(rawY, safeMargin), maxY)),
  };
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readFamiliarPosition(storage?: Storage | null): FamiliarPosition | null {
  const store = resolveStorage(storage);
  if (!store) {
    return null;
  }
  try {
    const raw = store.getItem(FAMILIAR_POSITION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = familiarPositionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeFamiliarPosition(pos: FamiliarPosition, storage?: Storage | null): boolean {
  const store = resolveStorage(storage);
  if (!store) {
    return false;
  }
  const parsed = familiarPositionSchema.safeParse(pos);
  if (!parsed.success) {
    return false;
  }
  try {
    store.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}

export function clearFamiliarPosition(storage?: Storage | null): void {
  const store = resolveStorage(storage);
  if (!store) {
    return;
  }
  try {
    store.removeItem(FAMILIAR_POSITION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted environments
  }
}
