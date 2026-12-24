export const ANALYTICS_WIDGET_IDS = [
  'kpi-grid',
  'activity-heatmap',
  'reading-velocity',
  'goal-projection',
  'genre-distribution',
  'top-authors',
  'library-composition',
  'rating-profile',
  'reading-habits',
  'length-longevity',
  'publication-eras',
  'saga-analytics',
  'backlog-publishers',
  'ownership-spending',
  'personal-records',
  'top-longest-books',
  'top-rated-books',
] as const;

export type AnalyticsWidgetId = (typeof ANALYTICS_WIDGET_IDS)[number];

export type AnalyticsWidgetSpan = 'compact' | 'full';

export interface AnalyticsWidgetSlot {
  id: AnalyticsWidgetId;
  visible: boolean;
  span: AnalyticsWidgetSpan;
}

export type AnalyticsBuiltinPresetId =
  'editorial' | 'minimalist' | 'habits-focus' | 'collector' | 'deep-data';

export type AnalyticsLayoutPresetId = AnalyticsBuiltinPresetId | 'custom';

export interface AnalyticsLayoutPreferences {
  preset: AnalyticsLayoutPresetId;
  widgets: AnalyticsWidgetSlot[];
}

export interface AnalyticsWidgetDefinition {
  readonly id: AnalyticsWidgetId;
  readonly defaultVisible: boolean;
  readonly defaultSpan: AnalyticsWidgetSpan;
  readonly allowSpanToggle: boolean;
}

export const ANALYTICS_BUILTIN_PRESETS: readonly AnalyticsBuiltinPresetId[] = [
  'editorial',
  'minimalist',
  'habits-focus',
  'collector',
  'deep-data',
] as const;

export const ANALYTICS_WIDGET_REGISTRY: Readonly<
  Record<AnalyticsWidgetId, AnalyticsWidgetDefinition>
> = {
  'kpi-grid': {
    id: 'kpi-grid',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: false,
  },
  'activity-heatmap': {
    id: 'activity-heatmap',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: false,
  },
  'reading-velocity': {
    id: 'reading-velocity',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: true,
  },
  'goal-projection': {
    id: 'goal-projection',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: true,
  },
  'genre-distribution': {
    id: 'genre-distribution',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'top-authors': {
    id: 'top-authors',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'library-composition': {
    id: 'library-composition',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: true,
  },
  'rating-profile': {
    id: 'rating-profile',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'reading-habits': {
    id: 'reading-habits',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'length-longevity': {
    id: 'length-longevity',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'publication-eras': {
    id: 'publication-eras',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'saga-analytics': {
    id: 'saga-analytics',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'backlog-publishers': {
    id: 'backlog-publishers',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'ownership-spending': {
    id: 'ownership-spending',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: true,
  },
  'personal-records': {
    id: 'personal-records',
    defaultVisible: true,
    defaultSpan: 'full',
    allowSpanToggle: true,
  },
  'top-longest-books': {
    id: 'top-longest-books',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
  'top-rated-books': {
    id: 'top-rated-books',
    defaultVisible: true,
    defaultSpan: 'compact',
    allowSpanToggle: true,
  },
};

const MINIMALIST_VISIBLE_IDS: readonly AnalyticsWidgetId[] = [
  'kpi-grid',
  'activity-heatmap',
  'reading-velocity',
  'goal-projection',
];

const HABITS_FOCUS_VISIBLE_IDS: readonly AnalyticsWidgetId[] = [
  'kpi-grid',
  'activity-heatmap',
  'reading-velocity',
  'goal-projection',
  'reading-habits',
  'personal-records',
  'length-longevity',
];

const COLLECTOR_VISIBLE_IDS: readonly AnalyticsWidgetId[] = [
  'kpi-grid',
  'library-composition',
  'ownership-spending',
  'saga-analytics',
  'backlog-publishers',
  'genre-distribution',
  'top-authors',
  'top-rated-books',
];

const DEEP_DATA_ORDER: readonly AnalyticsWidgetId[] = [
  'kpi-grid',
  'genre-distribution',
  'length-longevity',
  'publication-eras',
  'library-composition',
  'rating-profile',
  'top-authors',
  'top-longest-books',
  'top-rated-books',
  'saga-analytics',
  'backlog-publishers',
  'ownership-spending',
  'reading-velocity',
  'activity-heatmap',
  'reading-habits',
  'goal-projection',
  'personal-records',
];

function createSlot(id: AnalyticsWidgetId, visible?: boolean): AnalyticsWidgetSlot {
  const def = ANALYTICS_WIDGET_REGISTRY[id];
  return {
    id,
    visible: visible ?? def.defaultVisible,
    span: def.defaultSpan,
  };
}

function buildSelectivePreset(
  preset: AnalyticsBuiltinPresetId,
  visibleIds: readonly AnalyticsWidgetId[]
): AnalyticsLayoutPreferences {
  const visibleSet = new Set<AnalyticsWidgetId>(visibleIds);
  const visibleSlots = visibleIds.map((id) => createSlot(id, true));
  const hiddenSlots = ANALYTICS_WIDGET_IDS.filter((id) => !visibleSet.has(id)).map((id) =>
    createSlot(id, false)
  );
  return {
    preset,
    widgets: [...visibleSlots, ...hiddenSlots],
  };
}

export function getAnalyticsLayoutPreset(
  preset: AnalyticsBuiltinPresetId
): AnalyticsLayoutPreferences {
  if (preset === 'minimalist') {
    return buildSelectivePreset('minimalist', MINIMALIST_VISIBLE_IDS);
  }

  if (preset === 'habits-focus') {
    return buildSelectivePreset('habits-focus', HABITS_FOCUS_VISIBLE_IDS);
  }

  if (preset === 'collector') {
    return buildSelectivePreset('collector', COLLECTOR_VISIBLE_IDS);
  }

  if (preset === 'deep-data') {
    return {
      preset: 'deep-data',
      widgets: DEEP_DATA_ORDER.map((id) => createSlot(id, true)),
    };
  }

  return {
    preset: 'editorial',
    widgets: ANALYTICS_WIDGET_IDS.map((id) => createSlot(id)),
  };
}

export const DEFAULT_ANALYTICS_LAYOUT: AnalyticsLayoutPreferences =
  getAnalyticsLayoutPreset('editorial');
