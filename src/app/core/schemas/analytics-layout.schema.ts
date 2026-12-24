import '../zod-config';
import * as z from 'zod';
import {
  ANALYTICS_WIDGET_IDS,
  ANALYTICS_WIDGET_REGISTRY,
  AnalyticsLayoutPreferences,
  AnalyticsWidgetId,
  AnalyticsWidgetSlot,
  getAnalyticsLayoutPreset,
} from '../models/analytics-layout.model';

const AnalyticsWidgetIdSchema = z.enum(ANALYTICS_WIDGET_IDS);
const AnalyticsWidgetSpanSchema = z.enum(['compact', 'full']);
const AnalyticsLayoutPresetIdSchema = z.enum([
  'editorial',
  'minimalist',
  'habits-focus',
  'collector',
  'deep-data',
  'custom',
]);

const AnalyticsWidgetSlotSchema = z.object({
  id: AnalyticsWidgetIdSchema,
  visible: z.boolean(),
  span: AnalyticsWidgetSpanSchema,
});

function resolveValidSpan(
  id: AnalyticsWidgetId,
  requestedSpan: AnalyticsWidgetSlot['span']
): AnalyticsWidgetSlot['span'] {
  const definition = ANALYTICS_WIDGET_REGISTRY[id];
  return definition.allowSpanToggle ? requestedSpan : definition.defaultSpan;
}

export function normalizeAnalyticsWidgetSlots(raw: unknown): AnalyticsWidgetSlot[] {
  const seen = new Set<AnalyticsWidgetId>();
  const normalized: AnalyticsWidgetSlot[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 64)) {
      const parsed = AnalyticsWidgetSlotSchema.safeParse(item);
      if (parsed.success && !seen.has(parsed.data.id)) {
        seen.add(parsed.data.id);
        normalized.push({
          id: parsed.data.id,
          visible: parsed.data.visible,
          span: resolveValidSpan(parsed.data.id, parsed.data.span),
        });
      }
    }
  }

  for (const widgetId of ANALYTICS_WIDGET_IDS) {
    if (!seen.has(widgetId)) {
      const definition = ANALYTICS_WIDGET_REGISTRY[widgetId];
      normalized.push({
        id: widgetId,
        visible: definition.defaultVisible,
        span: definition.defaultSpan,
      });
    }
  }

  return normalized;
}

export const AnalyticsLayoutPreferencesSchema = z.object({
  preset: AnalyticsLayoutPresetIdSchema.catch('editorial'),
  widgets: z
    .unknown()
    .optional()
    .transform((val) => normalizeAnalyticsWidgetSlots(val)),
});

export function parseAnalyticsLayoutPreferences(raw: unknown): AnalyticsLayoutPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return getAnalyticsLayoutPreset('editorial');
  }

  const parsed = AnalyticsLayoutPreferencesSchema.safeParse(raw);
  if (parsed.success) {
    if (parsed.data.preset !== 'custom') {
      return getAnalyticsLayoutPreset(parsed.data.preset);
    }
    return parsed.data;
  }

  return getAnalyticsLayoutPreset('editorial');
}
