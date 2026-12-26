# Task 35A.1: Background Task Engine, Web Notifications Bridge & Settings Governance

## Objective

Create the reactive `BackgroundTaskService` in `@core/*`, the opt-in Web Notifications API helper, Zod-bounded user preferences in `AppPreferencesService`, `/settings?tab=general` controls + search entries, and `es`/`en` i18n copy.

## Target Files & Line Pointers

- **New:** `src/app/core/models/background-task.model.ts`
- **New:** `src/app/core/utils/background-notifications.utils.ts`
- **New:** `src/app/core/services/background-task.service.ts`
- **New:** `src/app/core/services/background-task.service.spec.ts`
- **New:** `src/app/core/utils/background-notifications.utils.spec.ts`
- **Edit:** `src/app/core/models/app-preferences.model.ts` (lines 80–208: add `BackgroundTaskAutoDismiss`, `backgroundTaskAutoDismiss`, `backgroundSystemNotifications` + defaults)
- **Edit:** `src/app/core/schemas/app-preferences.schema.ts` (lines 45–356: Zod v4 enum + boolean with `.catch(...)` defaults)
- **Edit:** `src/app/core/services/app-preferences.service.ts` (expose `backgroundTaskAutoDismiss`, `backgroundSystemNotifications`, and setters; ensure `resetToDefaults()` resets them)
- **Edit:** `src/app/core/i18n/i18n.types.ts`, `src/app/core/i18n/es.ts`, `src/app/core/i18n/en.ts` (add `backgroundTasks` copy + settings labels)
- **Edit:** `src/app/features/settings/pages/settings-page/settings-page.html` & `settings-page.ts` (or general settings section component) + `src/app/features/settings/models/settings-navigation.model.ts` (register `SETTINGS_SEARCH_ENTRIES`)
- **Edit (if needed):** `angular.json` (lines 58–61: raise `initial.maximumError` from `985kB` to `1050kB` if initial bundle exceeds `985kB`)

## Detailed Specification

### 1. Data Model (`src/app/core/models/background-task.model.ts`)

- `BackgroundTaskCategory`: `'backup' | 'import' | 'folder-sync' | 'enrichment' | 'converter' | 'audiobook' | 'ereader' | 'other'`
- `BackgroundTaskStatus`: `'running' | 'completed' | 'failed' | 'cancelled'`
- `BackgroundTaskAction`: `{ id: string; label: string; kind?: 'primary' | 'secondary'; run: () => void | Promise<void> }`
- `BackgroundTaskItem`:
  - `id: string`
  - `category: BackgroundTaskCategory`
  - `title: string`
  - `subtitle?: string`
  - `status: BackgroundTaskStatus`
  - `progress: number | null` (`0–100` clamped integer, or `null` for indeterminate)
  - `cancellable: boolean`
  - `startedAt: number`
  - `finishedAt?: number`
  - `errorMessage?: string`
  - `actions?: readonly BackgroundTaskAction[]`
  - `hasRetry: boolean`
- `StartBackgroundTaskOptions`:
  - `category: BackgroundTaskCategory`
  - `title: string`
  - `subtitle?: string`
  - `progress?: number | null`
  - `abortController?: AbortController`
  - `onCancel?: () => void`
  - `onRetry?: () => void | Promise<void>`
  - `onDispose?: () => void`
- `BackgroundTaskHandle`:
  - `readonly id: string`
  - `readonly signal?: AbortSignal`
  - `update(patch: { title?: string; subtitle?: string; progress?: number | null }): void`
  - `complete(options?: { subtitle?: string; actions?: readonly BackgroundTaskAction[]; onDispose?: () => void }): void`
  - `fail(errorMessage: string, options?: { subtitle?: string; onRetry?: () => void | Promise<void> }): void`
  - `cancel(subtitle?: string): void`
- Constants: `MAX_BACKGROUND_TASK_HISTORY = 10`.

### 2. Service (`src/app/core/services/background-task.service.ts`)

- `providedIn: 'root'`, Signals only (`signal`, `computed`), injects `AppPreferencesService`, `I18nService`, `DestroyRef`.
- Public signals:
  - `tasks`: `Signal<readonly BackgroundTaskItem[]>` (newest first, capped at `MAX_BACKGROUND_TASK_HISTORY` total; active `running` tasks are never evicted before finished tasks).
  - `activeTasks`: `computed(() => tasks().filter(t => t.status === 'running'))`
  - `failedTasks`: `computed(() => tasks().filter(t => t.status === 'failed'))`
  - `completedTasks`: `computed(() => tasks().filter(t => t.status === 'completed' || t.status === 'cancelled'))`
  - `hasActiveTasks`, `hasVisibleTasks`, `activeCount`, `aggregateProgress` (average of deterministic active tasks, or `null` when all active tasks are indeterminate).
  - `isPanelOpen`: `signal(false)` + `openPanel()`, `closePanel()`, `togglePanel()`.
  - `liveAnnouncement`: `signal<string>('')` for polite `aria-live="polite"` transitions (`started`, `completed`, `failed`, `cancelled`).
- Public methods:
  - `startTask(options: StartBackgroundTaskOptions): BackgroundTaskHandle`
  - `cancelTask(id: string): void` — aborts `AbortController` and/or calls `onCancel()`, transitions to `'cancelled'`.
  - `retryTask(id: string): void` — removes/dismisses failed entry and invokes stored `onRetry()`.
  - `runAction(taskId: string, actionId: string): Promise<void>`
  - `dismissTask(id: string): void` — clears timer, calls `onDispose()`, removes task from list (auto-closes panel if list becomes empty).
  - `clearFinished(): void` — dismisses all `completed` and `cancelled` tasks (keeps `running` and `failed` tasks).
- Auto-dismiss behavior:
  - Reads `appPreferences.backgroundTaskAutoDismiss()` (`'5s' | '10s' | 'manual'`, default `'5s'`).
  - Only `completed` and `cancelled` tasks schedule auto-dismiss timers (`5000ms` or `10000ms`). **Never** auto-dismiss `failed` tasks.
  - Pause/defer auto-dismiss while `isPanelOpen()` is `true` so items don't vanish under the user's pointer; re-schedule when the panel closes.
  - Clean up all timers and `onDispose()` callbacks in `DestroyRef.onDestroy()`.
- System notifications:
  - On `complete` or `fail`, if `appPreferences.backgroundSystemNotifications()` is `true`, call `sendBackgroundSystemNotification(...)` which only fires when `document.hidden === true` and `Notification.permission === 'granted'`.

### 3. Web Notifications Helper (`src/app/core/utils/background-notifications.utils.ts`)

- Pure, SSR/jsdom-safe wrappers around `window.Notification`:
  - `isSystemNotificationSupported(): boolean`
  - `getSystemNotificationPermission(): NotificationPermission | 'unsupported'`
  - `requestSystemNotificationPermission(): Promise<NotificationPermission | 'unsupported'>`
  - `sendBackgroundSystemNotification(title: string, body: string, tag?: string): boolean` (strictly checks `typeof document !== 'undefined' && document.hidden` and `Notification.permission === 'granted'`; clicking the notification calls `window.focus()`).

### 4. Preferences & `/settings?tab=general` Governance

- Add to `AppPreferences`:
  - `backgroundTaskAutoDismiss: '5s' | '10s' | 'manual'` (default `'5s'`)
  - `backgroundSystemNotifications: boolean` (default `false`)
- Expose inside `/settings?tab=general` (clean card/section "Notificaciones de tareas en segundo plano" / "Background task notifications"):
  - `<app-ui-select>` for auto-dismiss timing (`5s`, `10s`, `Manual`) with `id`/`name`.
  - Toggle button for opt-in system notifications: enabling calls `requestSystemNotificationPermission()`; if `'denied'` or `'unsupported'`, keep preference `false` and show a clear inline helper hint.
- Register entries in `SETTINGS_SEARCH_ENTRIES` with bilingual keywords (`notificaciones`, `tareas`, `segundo plano`, `progreso`, `background`, `notifications`, `tasks`).

## Acceptance Criteria

1. `BackgroundTaskService` handles concurrent tasks, deterministic/indeterminate progress, cancellation, retry, result actions, `onDispose()` cleanup, 10-item cap, and auto-dismiss pausing while panel is open.
2. Failed tasks never auto-dismiss; system notifications only fire when opt-in is enabled AND `document.hidden === true`.
3. `/settings?tab=general` exposes both preferences, persists across reloads via `AppPreferencesService` + Zod v4, and is discoverable via Settings Search.
4. Full unit test coverage in `background-task.service.spec.ts` and `background-notifications.utils.spec.ts`.
5. `npm run verify:quiet` passes cleanly.
