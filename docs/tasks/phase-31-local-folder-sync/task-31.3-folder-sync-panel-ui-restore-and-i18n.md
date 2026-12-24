# Task 31.3 — Local Folder Sync Panel UI, Restore-to-Workspace Handoff, i18n (`es`/`en`) & Settings Search

## Objective

Build the accessible, theme-aware, mobile-symmetric `<app-local-folder-sync-panel>` inside `/settings?tab=data`, wire direct **Restore from folder** handoff into `BackupImportPanelComponent` / `<app-import-workspace>`, register complete `es`/`en` translations (keeping `en` lazy-loaded), and index the feature in `SETTINGS_SEARCH_ENTRIES_DATA`.

---

## Target Files & Line Pointers

- `src/app/core/icons/lucide-icons.ts`: Register any needed Lucide SVG path icons (e.g., `LucideFolderSync`, `LucideFolderOpen`, `LucideUnlink` — reuse existing icons like `LucideFolder`, `LucideRefreshCw`, `LucideDownload`, `LucideLock`, `LucideShieldCheck` where already registered).
- `src/app/features/settings/components/backup-import-panel/backup-import-panel.ts` (`L140-L165`):
  - Expose `async loadExternalFile(file: File): Promise<void>` delegating to `await this.processFile(file)` so `DataPortabilitySectionComponent` can feed a backup `File` read from the linked folder straight into the existing Import Workspace (supporting both plain `.zip` and encrypted `.enc.json` decryption flows).
- **New:** `src/app/features/settings/components/local-folder-sync-panel/`
  - `local-folder-sync-panel.ts` (`OnPush`, standalone, `host: { class: 'block' }`)
  - `local-folder-sync-panel.html`
  - `local-folder-sync-panel.spec.ts`
  - **UI states & controls:**
    1. **Header:** Title, 1-line Local-First description (mentioning Dropbox, Nextcloud, Syncthing, Google Drive Desktop), and status badge (linked folder name + permission state pill OR "Not linked" / "Unsupported browser").
    2. **Unsupported Browser State (`!folderSync.isSupported()`):**
       - Concise info banner explaining File System Access API requires a Chromium-based desktop browser.
       - Full-width/symmetric fallback button `[data-testid="folder-sync-fallback-download-btn"]` (`>= 44×44px`) invoking `DataPortabilityService.downloadZipBundle()` and emitting `statusFeedback`.
    3. **Supported — Unlinked State:**
       - Primary CTA `[data-testid="folder-sync-link-btn"]` (`min-h-[44px] w-full sm:w-auto`) to link a local folder.
    4. **Supported — Linked State:**
       - Re-auth / due banner `[data-testid="folder-sync-reauth-banner"]` shown when `folderSync.needsReauthForAutoSync()` is true, with 1-click **"Reauthorize & sync"** action.
       - Metadata row: linked folder name (`[data-testid="folder-sync-folder-name"]`), permission pill (`[data-testid="folder-sync-permission-badge"]`), and formatted `lastFolderSyncAt` via memoized `getDateTimeFormatter`.
       - **Primary Actions (symmetric `grid-cols-1 sm:grid-cols-2` or `grid-cols-2` with zero orphan wraps):**
         - `[data-testid="folder-sync-now-btn"]` — **Sync now** (shows busy state while syncing; if `folderSyncEncryptBackups()` is enabled, reveals inline passphrase input + confirm button `[data-testid="folder-sync-passphrase-input"]` & `[data-testid="folder-sync-confirm-encrypted-btn"]` with `id`/`name` and show/hide toggle).
         - `[data-testid="folder-sync-restore-btn"]` — **Restore from folder** (calls `folderSync.readLatestBackupFile()` and emits `(restoreFileLoaded)` to parent).
       - **Secondary Actions (symmetric `grid-cols-2`):**
         - `[data-testid="folder-sync-change-btn"]` — **Change folder**
         - `[data-testid="folder-sync-unlink-btn"]` — **Unlink folder**
       - **Configuration Controls (clean 2-column responsive grid, every control has `id`/`name`):**
         - Frequency `<app-ui-select>` (`off` / `daily` / `weekly`) — `[data-testid="folder-sync-frequency-select"]`
         - File Strategy `<app-ui-select>` (`rolling` / `dated` / `both`) — `[data-testid="folder-sync-strategy-select"]`
         - Max Snapshots `<app-ui-select>` (`3`, `5`, `10`, `15`, `30`) shown when strategy is `'dated'` or `'both'` — `[data-testid="folder-sync-max-snapshots-select"]`
         - Toggle: **Include eBooks** (`[data-testid="folder-sync-include-ebooks-toggle"]`)
         - Toggle: **Encrypt backups with passphrase** (`[data-testid="folder-sync-encrypt-toggle"]`) with brief hint that passphrase is asked on each sync and never stored.
- `src/app/features/settings/components/data-portability-section/data-portability-section.html` & `.ts`:
  - Embed `<div data-setting-id="local-folder-sync" ...><app-local-folder-sync-panel ... /></div>` inside the Data Portability section (below the Export/Import panels and above External Migration, or cleanly stacked in the studio) and connect `(restoreFileLoaded)="onFolderRestoreFile($event)"` calling `importPanel.loadExternalFile(file)` and scrolling the Import Workspace into view.
  - Also pass `[highlightedSettingId]` or ensure `SettingsPage` highlights `[data-setting-id="local-folder-sync"]` seamlessly when navigated via Settings Search.
- **i18n (`es` default + lazy `en`):**
  - **New:** `src/app/core/i18n/domains/settings/settings-folder-sync.i18n.ts` (`ES_SETTINGS_FOLDER_SYNC`)
  - **New:** `src/app/core/i18n/domains/settings/settings-folder-sync.en.i18n.ts` (`EN_SETTINGS_FOLDER_SYNC` — never co-exported with `ES_*`)
  - Wire into `src/app/core/i18n/i18n.types.ts`, `src/app/core/i18n/es.ts`, and `src/app/core/i18n/en.ts` (under `settings.folderSync`).
- `src/app/features/settings/models/settings-search-entries-data.data.ts`:
  - Add entry `id: 'local-folder-sync'`, `tab: 'data'`, `settingId: 'local-folder-sync'`, bilingual title/description and keywords (`carpeta`, `folder`, `sync`, `sincronizacion`, `dropbox`, `nextcloud`, `syncthing`, `backup`, `automatica`, `file system`).

---

## Requirements & Guardrails

- Load `.agents/skills/responsive-mobile-design/SKILL.md` before styling the panel.
- Zero horizontal overflow at `320px`, `375px`, `412px`, `768px`, `1280px`.
- Touch targets `>= 44×44px` on all interactive controls.
- Full `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` compliance; no `transition-all`.
- Every `<input>` / `<select>` declares `id` and `name`.
- No `CommonModule`; use `@if`/`@for`, `<svg [lucideIcon]>`, `<app-ui-select>`.

---

## Verification & Tests

- Add `src/app/features/settings/components/local-folder-sync-panel/local-folder-sync-panel.spec.ts` testing:
  - Unsupported browser fallback card & `.ZIP` download trigger.
  - Unlinked state → Link folder click.
  - Linked state: folder name, permission badge, sync now, encrypted passphrase prompt validation, restore from folder event emission, change/unlink, frequency/strategy/max-snapshots/toggles updates.
  - Re-auth banner visibility & click behavior.
- Update `src/app/features/settings/components/data-portability-section/data-portability-section.spec.ts` (if present) to verify `restoreFileLoaded` routes into `BackupImportPanelComponent.loadExternalFile()`.
- Run `npm run test:file -- <spec>` and `npm run verify:fast:quiet`.
- Mark `[x]` for Task 31.3 in `docs/tasks/phase-31-local-folder-sync/index.md` and commit (`feat(settings): add local folder sync panel, restore handoff, and i18n`).
