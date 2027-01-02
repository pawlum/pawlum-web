import { AppPreferences, ConfigurableMetadataProvider } from '../models/app-preferences.model';
import { AnalyticsWidgetId, AnalyticsWidgetSlot } from '../models/analytics-layout.model';

export function reorderAnalyticsWidgets(
  currentWidgets: readonly AnalyticsWidgetSlot[],
  orderedIds: readonly AnalyticsWidgetId[]
): AnalyticsWidgetSlot[] {
  const slotMap = new Map<AnalyticsWidgetId, AnalyticsWidgetSlot>(
    currentWidgets.map((slot) => [slot.id, slot])
  );
  const seen = new Set<AnalyticsWidgetId>();
  const reordered: AnalyticsWidgetSlot[] = [];

  for (const id of orderedIds) {
    const slot = slotMap.get(id);
    if (slot && !seen.has(id)) {
      seen.add(id);
      reordered.push(slot);
    }
  }

  for (const slot of currentWidgets) {
    if (!seen.has(slot.id)) {
      reordered.push(slot);
    }
  }

  return reordered;
}

export function moveAnalyticsWidget(
  widgets: readonly AnalyticsWidgetSlot[],
  id: AnalyticsWidgetId,
  direction: 'up' | 'down'
): AnalyticsWidgetSlot[] | null {
  const list = [...widgets];
  const index = list.findIndex((slot) => slot.id === id);
  if (index === -1) {
    return null;
  }
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= list.length) {
    return null;
  }
  const [moved] = list.splice(index, 1);
  list.splice(targetIndex, 0, moved);
  return list;
}

export function moveMetadataProvider(
  providers: AppPreferences['metadataProviders'],
  id: ConfigurableMetadataProvider,
  direction: 'up' | 'down'
): AppPreferences['metadataProviders'] | null {
  const list = [...providers];
  const index = list.findIndex((provider) => provider.id === id);
  if (index === -1) {
    return null;
  }
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= list.length) {
    return null;
  }
  const [moved] = list.splice(index, 1);
  list.splice(targetIndex, 0, moved);
  return list;
}

export function toggleMetadataProvider(
  providers: AppPreferences['metadataProviders'],
  id: ConfigurableMetadataProvider
): AppPreferences['metadataProviders'] {
  return providers.map((provider) =>
    provider.id === id ? { ...provider, enabled: !provider.enabled } : provider
  );
}

export function setWidgetVisibility(
  widgets: readonly AnalyticsWidgetSlot[],
  id: AnalyticsWidgetId,
  visible: boolean
): AnalyticsWidgetSlot[] {
  return widgets.map((slot) => (slot.id === id ? { ...slot, visible } : slot));
}
