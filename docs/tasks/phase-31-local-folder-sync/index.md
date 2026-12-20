# Phase 31: Local Folder Auto-Backup Sync (File System Access API)

- **Status:** Future Roadmap Concept (Post-Phase 30 — run `/grill-me` before breaking down into atomic tasks)
- **Primary Objective:** Enable zero-cloud, 100% Local-First 1-click or periodic backup synchronization directly into a user-selected local folder (e.g., inside Dropbox, Nextcloud, Syncthing, iCloud Drive, or Google Drive Desktop) using the browser's **File System Access API** (`window.showDirectoryPicker()`), eliminating repeated manual file downloads while preserving full privacy and graceful fallback on browsers without File System Access support.

---

## Core Product Scope (Concept)

1. **Folder Linking & Permission Persistence:**
   - Persist the user-granted `FileSystemDirectoryHandle` in IndexedDB (`settingsHandles` store) so returning sessions can re-request permission cleanly with 1 click.
   - Feature-detect `showDirectoryPicker` cleanly: show the control only on supported desktop Chromium browsers and display a concise unsupported notice / standard `.ZIP` download fallback on Firefox/Safari/mobile.
2. **1-Click & Smart Diff Backup Sync:**
   - Write versioned or rolling `pawlum-backup.zip` (optionally AES-GCM encrypted using the existing Web Crypto engine) directly into the linked folder without cluttering the user's `Downloads/` directory.
   - Track `lastFolderSyncAt` in `AppPreferencesService` and display sync status inside `/settings?tab=data`.
3. **Settings & Privacy Governance (`AGENTS.md` Rule 11):**
   - Strictly opt-in, 100% client-side, never uploads to any server, and works in `offlineMode`.
   - Expose clear _"Unlink folder"_ and _"Sync now"_ controls in `/settings?tab=data` indexed in `SETTINGS_SEARCH_ENTRIES`.
