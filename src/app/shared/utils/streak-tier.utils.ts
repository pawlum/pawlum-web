export type StreakTierId =
  | 'dormant'
  | 'spark'
  | 'small-flame'
  | 'growing-flame'
  | 'intense-flame'
  | 'bonfire'
  | 'radiant-blaze'
  | 'eternal-flame';

export type StreakSvgVariant =
  'ember' | 'spark' | 'small' | 'medium' | 'tall' | 'bonfire' | 'blaze' | 'eternal';

export interface StreakTierDescriptor {
  id: StreakTierId;
  level: number;
  minDays: number;
  nextMilestone: number | null;
  containerClass: string;
  flameClass: string;
  auraClass: string;
  badgeClass: string;
  svgVariant: StreakSvgVariant;
}

const STREAK_TIERS: readonly StreakTierDescriptor[] = [
  {
    id: 'eternal-flame',
    level: 7,
    minDays: 100,
    nextMilestone: null,
    containerClass:
      'border border-violet-400/50 bg-gradient-to-br from-violet-500/20 via-fuchsia-500/15 to-amber-400/25 text-violet-600 dark:text-violet-300 shadow-sm',
    flameClass: 'text-violet-600 dark:text-violet-300',
    auraClass: 'bg-violet-500/25',
    badgeClass: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    svgVariant: 'eternal',
  },
  {
    id: 'radiant-blaze',
    level: 6,
    minDays: 60,
    nextMilestone: 100,
    containerClass:
      'border border-amber-400/50 bg-gradient-to-br from-rose-500/20 to-amber-500/25 text-rose-600 dark:text-amber-300 shadow-sm',
    flameClass: 'text-rose-600 dark:text-amber-300',
    auraClass: 'bg-amber-500/25',
    badgeClass: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-amber-300',
    svgVariant: 'blaze',
  },
  {
    id: 'bonfire',
    level: 5,
    minDays: 30,
    nextMilestone: 60,
    containerClass:
      'border border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400 shadow-xs',
    flameClass: 'text-rose-600 dark:text-rose-400',
    auraClass: 'bg-rose-500/20',
    badgeClass: 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    svgVariant: 'bonfire',
  },
  {
    id: 'intense-flame',
    level: 4,
    minDays: 15,
    nextMilestone: 30,
    containerClass:
      'border border-orange-500/45 bg-orange-500/20 text-orange-600 dark:text-orange-400',
    flameClass: 'text-orange-600 dark:text-orange-400',
    auraClass: 'bg-orange-500/20',
    badgeClass: 'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300',
    svgVariant: 'tall',
  },
  {
    id: 'growing-flame',
    level: 3,
    minDays: 8,
    nextMilestone: 15,
    containerClass:
      'border border-orange-500/35 bg-orange-500/15 text-orange-500 dark:text-orange-400',
    flameClass: 'text-orange-500 dark:text-orange-400',
    auraClass: 'bg-orange-500/15',
    badgeClass: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300',
    svgVariant: 'medium',
  },
  {
    id: 'small-flame',
    level: 2,
    minDays: 4,
    nextMilestone: 8,
    containerClass: 'border border-amber-500/35 bg-amber-500/15 text-amber-500 dark:text-amber-400',
    flameClass: 'text-amber-500 dark:text-amber-400',
    auraClass: 'bg-amber-500/15',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    svgVariant: 'small',
  },
  {
    id: 'spark',
    level: 1,
    minDays: 1,
    nextMilestone: 4,
    containerClass: 'border border-amber-500/25 bg-amber-500/12 text-amber-500 dark:text-amber-400',
    flameClass: 'text-amber-500 dark:text-amber-400',
    auraClass: 'bg-amber-400/12',
    badgeClass: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    svgVariant: 'spark',
  },
  {
    id: 'dormant',
    level: 0,
    minDays: 0,
    nextMilestone: 1,
    containerClass: 'border border-subtle bg-surface-subtle text-ink-muted',
    flameClass: 'text-ink-muted',
    auraClass: 'bg-transparent',
    badgeClass: 'border-subtle bg-surface-subtle text-ink-secondary',
    svgVariant: 'ember',
  },
];

export function resolveStreakTier(currentStreak: number): StreakTierDescriptor {
  const normalizedDays = Number.isFinite(currentStreak)
    ? Math.max(0, Math.floor(currentStreak))
    : 0;

  for (const tier of STREAK_TIERS) {
    if (normalizedDays >= tier.minDays) {
      return tier;
    }
  }

  return STREAK_TIERS[STREAK_TIERS.length - 1];
}
