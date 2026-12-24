import {
  ANALYTICS_WIDGET_IDS,
  ANALYTICS_WIDGET_REGISTRY,
  getAnalyticsLayoutPreset,
} from '../models/analytics-layout.model';
import { parseAnalyticsLayoutPreferences } from './analytics-layout.schema';

describe('analytics-layout.schema', () => {
  it('returns the editorial preset when raw input is missing or non-object', () => {
    const expected = getAnalyticsLayoutPreset('editorial');

    expect(parseAnalyticsLayoutPreferences(undefined)).toEqual(expected);
    expect(parseAnalyticsLayoutPreferences(null)).toEqual(expected);
    expect(parseAnalyticsLayoutPreferences('invalid')).toEqual(expected);
    expect(parseAnalyticsLayoutPreferences([])).toEqual(expected);
  });

  it('deduplicates widget IDs, discards unknown IDs, and appends missing widgets', () => {
    const parsed = parseAnalyticsLayoutPreferences({
      preset: 'custom',
      widgets: [
        { id: 'genre-distribution', visible: false, span: 'full' },
        { id: 'genre-distribution', visible: true, span: 'compact' },
        { id: 'unknown-widget-id', visible: true, span: 'compact' },
        { id: 'kpi-grid', visible: true, span: 'full' },
      ],
    });

    expect(parsed.preset).toBe('custom');
    expect(parsed.widgets).toHaveLength(ANALYTICS_WIDGET_IDS.length);
    expect(parsed.widgets[0]).toEqual({
      id: 'genre-distribution',
      visible: false,
      span: 'full',
    });
    expect(parsed.widgets[1]).toEqual({
      id: 'kpi-grid',
      visible: true,
      span: 'full',
    });

    const ids = parsed.widgets.map((slot) => slot.id);
    expect(new Set(ids).size).toBe(ANALYTICS_WIDGET_IDS.length);
    for (const expectedId of ANALYTICS_WIDGET_IDS) {
      expect(ids).toContain(expectedId);
    }
  });

  it('clamps span to defaultSpan for widgets where allowSpanToggle is false', () => {
    const parsed = parseAnalyticsLayoutPreferences({
      preset: 'custom',
      widgets: [
        { id: 'kpi-grid', visible: true, span: 'compact' },
        { id: 'activity-heatmap', visible: true, span: 'compact' },
        { id: 'reading-velocity', visible: true, span: 'compact' },
      ],
    });

    const kpiSlot = parsed.widgets.find((slot) => slot.id === 'kpi-grid');
    const heatmapSlot = parsed.widgets.find((slot) => slot.id === 'activity-heatmap');
    const velocitySlot = parsed.widgets.find((slot) => slot.id === 'reading-velocity');

    expect(ANALYTICS_WIDGET_REGISTRY['kpi-grid'].allowSpanToggle).toBe(false);
    expect(kpiSlot?.span).toBe('full');
    expect(heatmapSlot?.span).toBe('full');
    expect(velocitySlot?.span).toBe('compact');
  });

  it('falls back to the canonical editorial preset when preset is invalid', () => {
    const parsed = parseAnalyticsLayoutPreferences({
      preset: 'nonexistent-preset',
      widgets: [{ id: 'top-authors', visible: false, span: 'full' }],
    });

    expect(parsed).toEqual(getAnalyticsLayoutPreset('editorial'));
  });

  it('auto-reconciles built-in presets to latest default spans while preserving custom layouts', () => {
    const staleEditorial = parseAnalyticsLayoutPreferences({
      preset: 'editorial',
      widgets: [
        { id: 'goal-projection', visible: true, span: 'compact' },
        { id: 'library-composition', visible: true, span: 'compact' },
      ],
    });

    expect(staleEditorial.preset).toBe('editorial');
    expect(staleEditorial.widgets.find((w) => w.id === 'goal-projection')?.span).toBe('full');
    expect(staleEditorial.widgets.find((w) => w.id === 'library-composition')?.span).toBe('full');

    const staleMinimalist = parseAnalyticsLayoutPreferences({
      preset: 'minimalist',
      widgets: [{ id: 'goal-projection', visible: true, span: 'compact' }],
    });
    expect(staleMinimalist).toEqual(getAnalyticsLayoutPreset('minimalist'));
    expect(staleMinimalist.widgets.find((w) => w.id === 'goal-projection')?.span).toBe('full');

    const custom = parseAnalyticsLayoutPreferences({
      preset: 'custom',
      widgets: [
        { id: 'goal-projection', visible: true, span: 'compact' },
        { id: 'library-composition', visible: false, span: 'compact' },
      ],
    });
    expect(custom.preset).toBe('custom');
    expect(custom.widgets.find((w) => w.id === 'goal-projection')?.span).toBe('compact');
    expect(custom.widgets.find((w) => w.id === 'library-composition')).toEqual({
      id: 'library-composition',
      visible: false,
      span: 'compact',
    });
  });

  it('builds all 5 built-in presets with all 17 widgets registered', () => {
    const editorial = getAnalyticsLayoutPreset('editorial');
    const minimalist = getAnalyticsLayoutPreset('minimalist');
    const habitsFocus = getAnalyticsLayoutPreset('habits-focus');
    const collector = getAnalyticsLayoutPreset('collector');
    const deepData = getAnalyticsLayoutPreset('deep-data');

    expect(editorial.widgets).toHaveLength(17);
    expect(editorial.widgets.every((w) => w.visible)).toBe(true);

    expect(minimalist.widgets).toHaveLength(17);
    expect(minimalist.widgets.filter((w) => w.visible).map((w) => w.id)).toEqual([
      'kpi-grid',
      'activity-heatmap',
      'reading-velocity',
      'goal-projection',
    ]);
    expect(minimalist.widgets.find((w) => w.id === 'ownership-spending')?.visible).toBe(false);

    expect(habitsFocus.widgets).toHaveLength(17);
    expect(habitsFocus.widgets.filter((w) => w.visible).map((w) => w.id)).toEqual([
      'kpi-grid',
      'activity-heatmap',
      'reading-velocity',
      'goal-projection',
      'reading-habits',
      'personal-records',
      'length-longevity',
    ]);
    expect(habitsFocus.widgets.find((w) => w.id === 'genre-distribution')?.visible).toBe(false);

    expect(collector.widgets).toHaveLength(17);
    expect(collector.widgets.filter((w) => w.visible).map((w) => w.id)).toEqual([
      'kpi-grid',
      'library-composition',
      'ownership-spending',
      'saga-analytics',
      'backlog-publishers',
      'genre-distribution',
      'top-authors',
      'top-rated-books',
    ]);
    expect(collector.widgets.find((w) => w.id === 'reading-habits')?.visible).toBe(false);

    expect(deepData.widgets).toHaveLength(17);
    expect(deepData.widgets.every((w) => w.visible)).toBe(true);
    expect(deepData.widgets.slice(0, 5).map((w) => w.id)).toEqual([
      'kpi-grid',
      'genre-distribution',
      'length-longevity',
      'publication-eras',
      'library-composition',
    ]);

    expect(parseAnalyticsLayoutPreferences({ preset: 'habits-focus', widgets: [] })).toEqual(
      habitsFocus
    );
    expect(parseAnalyticsLayoutPreferences({ preset: 'collector', widgets: [] })).toEqual(
      collector
    );
  });

  it('migrates legacy persisted layouts without top-longest-books or top-rated-books', () => {
    const legacyLayout = {
      preset: 'custom',
      widgets: [
        { id: 'kpi-grid', visible: true, span: 'full' },
        { id: 'personal-records', visible: false, span: 'compact' },
      ],
    };

    const migrated = parseAnalyticsLayoutPreferences(legacyLayout);
    const longestSlot = migrated.widgets.find((w) => w.id === 'top-longest-books');
    const ratedSlot = migrated.widgets.find((w) => w.id === 'top-rated-books');

    expect(migrated.preset).toBe('custom');
    expect(migrated.widgets).toHaveLength(ANALYTICS_WIDGET_IDS.length);
    expect(longestSlot).toEqual({
      id: 'top-longest-books',
      visible: true,
      span: 'compact',
    });
    expect(ratedSlot).toEqual({
      id: 'top-rated-books',
      visible: true,
      span: 'compact',
    });
    expect(migrated.widgets.find((w) => w.id === 'ownership-spending')).toEqual({
      id: 'ownership-spending',
      visible: true,
      span: 'full',
    });
  });
});
