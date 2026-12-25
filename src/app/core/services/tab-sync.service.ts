import { DestroyRef, Injectable, inject } from '@angular/core';

export type TabSyncScope =
  | 'books'
  | 'readingLogs'
  | 'annotations'
  | 'seriesMetadata'
  | 'audiobooks'
  | 'preferences'
  | 'factoryReset';

export interface TabSyncEvent {
  sourceTabId: string;
  scope: TabSyncScope;
  timestamp: number;
}

export interface TabSyncSubscribeOptions {
  debounceMs?: number;
  destroyRef?: DestroyRef;
}

const CHANNEL_NAME = 'bookstack-sync';
const DEFAULT_DEBOUNCE_MS = 100;
const VALID_SCOPES = new Set<TabSyncScope>([
  'books',
  'readingLogs',
  'annotations',
  'seriesMetadata',
  'audiobooks',
  'preferences',
  'factoryReset',
]);

function generateTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isTabSyncEvent(value: unknown): value is TabSyncEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return false;
  }
  const candidate = value as Partial<TabSyncEvent>;
  return (
    typeof candidate.sourceTabId === 'string' &&
    candidate.sourceTabId.trim().length > 0 &&
    candidate.sourceTabId.length <= 128 &&
    typeof candidate.scope === 'string' &&
    VALID_SCOPES.has(candidate.scope as TabSyncScope) &&
    typeof candidate.timestamp === 'number' &&
    Number.isFinite(candidate.timestamp) &&
    candidate.timestamp > 0
  );
}

interface SubscriptionEntry {
  scopes: ReadonlySet<TabSyncScope>;
  debounceMs: number;
  handler: (event: TabSyncEvent) => void | Promise<void>;
  timerId: ReturnType<typeof setTimeout> | null;
}

/**
 * Zero-dependency cross-tab synchronization service backed by `BroadcastChannel`.
 * Filters out self-echoed messages and debounces incoming remote change bursts.
 */
@Injectable({
  providedIn: 'root',
})
export class TabSyncService {
  private readonly destroyRef = inject(DestroyRef);

  readonly tabId = generateTabId();
  private readonly subscriptions = new Set<SubscriptionEntry>();
  private channel: BroadcastChannel | null = null;

  private readonly onMessage = (event: MessageEvent<unknown>): void => {
    if (!isTabSyncEvent(event.data)) {
      return;
    }
    const payload = event.data;
    if (payload.sourceTabId === this.tabId) {
      return;
    }

    for (const entry of this.subscriptions) {
      if (!entry.scopes.has(payload.scope)) {
        continue;
      }
      if (entry.timerId !== null) {
        clearTimeout(entry.timerId);
        entry.timerId = null;
      }
      if (entry.debounceMs <= 0) {
        void entry.handler(payload);
      } else {
        entry.timerId = setTimeout(() => {
          entry.timerId = null;
          void entry.handler(payload);
        }, entry.debounceMs);
      }
    }
  };

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.addEventListener('message', this.onMessage);
      } catch {
        this.channel = null;
      }
    }

    this.destroyRef.onDestroy(() => {
      for (const entry of this.subscriptions) {
        if (entry.timerId !== null) {
          clearTimeout(entry.timerId);
          entry.timerId = null;
        }
      }
      this.subscriptions.clear();
      if (this.channel) {
        this.channel.removeEventListener('message', this.onMessage);
        this.channel.close();
        this.channel = null;
      }
    });
  }

  /**
   * Publishes a change notification to other open BookStack tabs.
   */
  notify(scope: TabSyncScope): void {
    if (!this.channel) {
      return;
    }
    const event: TabSyncEvent = {
      sourceTabId: this.tabId,
      scope,
      timestamp: Date.now(),
    };
    try {
      this.channel.postMessage(event);
    } catch {
      // Ignore postMessage failures in restricted/closing contexts
    }
  }

  /**
   * Subscribes to remote change events for one or more scopes, coalescing bursts.
   */
  onRemoteChange(
    scopes: TabSyncScope | readonly TabSyncScope[],
    handler: (event: TabSyncEvent) => void | Promise<void>,
    options?: TabSyncSubscribeOptions
  ): () => void {
    const scopeList = Array.isArray(scopes) ? scopes : [scopes];
    const entry: SubscriptionEntry = {
      scopes: new Set<TabSyncScope>(scopeList),
      debounceMs: options?.debounceMs ?? DEFAULT_DEBOUNCE_MS,
      handler,
      timerId: null,
    };
    this.subscriptions.add(entry);

    const unsubscribe = (): void => {
      if (entry.timerId !== null) {
        clearTimeout(entry.timerId);
        entry.timerId = null;
      }
      this.subscriptions.delete(entry);
    };

    options?.destroyRef?.onDestroy(unsubscribe);
    return unsubscribe;
  }
}
