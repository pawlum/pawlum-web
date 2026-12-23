import { ThemePackId } from './theme-pack.model';

export type FamiliarSpeciesId = 'orange-cat';

export type FamiliarMoodState = 'sleeping' | 'reading' | 'celebrating';

export type FamiliarVisibilityMode = 'auto' | 'always' | 'hidden';

export interface ReadingFamiliarSnapshot {
  readonly todayPages: number;
  readonly todayMinutes: number;
  readonly activeBookTitle: string | null;
  readonly streakDays: number;
}

export const DEFAULT_READING_FAMILIAR_SNAPSHOT: ReadingFamiliarSnapshot = {
  todayPages: 0,
  todayMinutes: 0,
  activeBookTitle: null,
  streakDays: 0,
};

export const FAMILIAR_CELEBRATION_MINUTES_THRESHOLD = 30;
export const FAMILIAR_CELEBRATION_PAGES_THRESHOLD = 30;

export function resolveFamiliarMood(snapshot: ReadingFamiliarSnapshot): FamiliarMoodState {
  const hasActivity = snapshot.todayPages > 0 || snapshot.todayMinutes > 0;
  if (!hasActivity) {
    return 'sleeping';
  }
  if (
    snapshot.todayMinutes >= FAMILIAR_CELEBRATION_MINUTES_THRESHOLD ||
    snapshot.todayPages >= FAMILIAR_CELEBRATION_PAGES_THRESHOLD
  ) {
    return 'celebrating';
  }
  return 'reading';
}

export function isReadingFamiliarVisible(
  mode: FamiliarVisibilityMode,
  themePack: ThemePackId,
  isReaderRoute: boolean
): boolean {
  if (isReaderRoute || mode === 'hidden') {
    return false;
  }
  if (mode === 'always') {
    return true;
  }
  return themePack === 'feline';
}
