import { describe, expect, it } from 'vitest';
import { resolveStreakTier } from './streak-tier.utils';

describe('resolveStreakTier', () => {
  it.each([
    [0, 'dormant', 1],
    [1, 'spark', 4],
    [4, 'small-flame', 8],
    [8, 'growing-flame', 15],
    [15, 'intense-flame', 30],
    [30, 'bonfire', 60],
    [60, 'radiant-blaze', 100],
    [100, 'eternal-flame', null],
  ])('selects the tier at %i days', (days, id, nextMilestone) => {
    expect(resolveStreakTier(days)).toMatchObject({ id, minDays: days, nextMilestone });
  });
  it('normalizes invalid, negative and fractional values', () => {
    expect(resolveStreakTier(Number.NaN).id).toBe('dormant');
    expect(resolveStreakTier(-1).id).toBe('dormant');
    expect(resolveStreakTier(3.9).id).toBe('spark');
    expect(resolveStreakTier(99).id).toBe('radiant-blaze');
  });
});
