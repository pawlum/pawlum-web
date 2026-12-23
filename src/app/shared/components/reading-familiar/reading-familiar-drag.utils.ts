import * as z from 'zod';

export const FAMILIAR_POSITION_STORAGE_KEY = 'pawlum_familiar_position';
export const FAMILIAR_DRAG_THRESHOLD_PX = 6;
export const FAMILIAR_VIEWPORT_MARGIN_PX = 12;

export const familiarPositionSchema = z.object({
  x: z.number().finite().min(0).max(10000),
  y: z.number().finite().min(0).max(10000),
});

export type FamiliarPosition = z.infer<typeof familiarPositionSchema>;

export type FamiliarHorizontalSide = 'left' | 'right';
export type FamiliarVerticalSide = 'top' | 'bottom';

export interface FamiliarSize {
  width: number;
  height: number;
}

/**
 * Determines which horizontal viewport margin is closest to the familiar's center.
 * Defaults to 'right' on an exact tie to match the app's default bottom-right anchor.
 */
export function resolveFamiliarHorizontalSide(
  pos: FamiliarPosition,
  elementSize: FamiliarSize,
  viewportSize: FamiliarSize
): FamiliarHorizontalSide {
  const centerX = pos.x + elementSize.width / 2;
  const distLeft = Math.max(0, centerX);
  const distRight = Math.max(0, viewportSize.width - centerX);
  return distLeft < distRight ? 'left' : 'right';
}

/**
 * Determines which vertical viewport margin is closest to the familiar's center.
 * Defaults to 'bottom' on an exact tie to match the app's default bottom-right anchor.
 */
export function resolveFamiliarVerticalSide(
  pos: FamiliarPosition,
  elementSize: FamiliarSize,
  viewportSize: FamiliarSize
): FamiliarVerticalSide {
  const centerY = pos.y + elementSize.height / 2;
  const distTop = Math.max(0, centerY);
  const distBottom = Math.max(0, viewportSize.height - centerY);
  return distTop < distBottom ? 'top' : 'bottom';
}

/**
 * Computes the new top-left position when collapsing or expanding the familiar so the
 * corner nearest to the closest viewport margins stays anchored while the panel opens
 * or closes inward toward the available screen space.
 */
export function computeToggledFamiliarPosition(
  currentPos: FamiliarPosition,
  currentSize: FamiliarSize,
  targetSize: FamiliarSize,
  viewportSize: FamiliarSize,
  horizontalSide: FamiliarHorizontalSide,
  verticalSide: FamiliarVerticalSide,
  margin: number = FAMILIAR_VIEWPORT_MARGIN_PX
): FamiliarPosition {
  const nextX =
    horizontalSide === 'right' ? currentPos.x + currentSize.width - targetSize.width : currentPos.x;
  const nextY =
    verticalSide === 'bottom'
      ? currentPos.y + currentSize.height - targetSize.height
      : currentPos.y;
  return clampFamiliarPosition({ x: nextX, y: nextY }, targetSize, viewportSize, margin);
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
