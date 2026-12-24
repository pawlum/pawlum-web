# Task 31B.3 — Local Folder Sync Mobile/Desktop Copy Clarity & `Web Share API` `.ZIP` Fallback

## Objective

Eliminate confusion on mobile PWAs (such as Brave or Chrome on Android, and Safari on iOS) where `window.showDirectoryPicker()` is unavailable:

1. Differentiate mobile/touch devices from unsupported desktop browsers (Firefox/Safari) with accurate, transparent bilingual `es`/`en` copy explaining that **no mobile browser currently supports persistent local folder access** while desktop Chromium browsers do.
2. Add a symmetric **"Share .ZIP backup"** action using `Web Share API` (`canShareFileType('application/zip', 'pawlum-backup.zip')` + `shareBlobFile()`) alongside **"Download .ZIP backup now"** so mobile users can send backups directly to Google Drive, Nextcloud, Syncthing, iCloud Drive, or Files in one tap.

---

## Target Files & Line Pointers

- `src/app/features/settings/utils/local-folder-sync.utils.ts` (`L15-L30`):
  - Add pure helper `isMobileOrTouchEnvironment(win?: Window | null, nav?: Navigator | null): boolean` (checking coarse pointer / mobile UA safely without throwing in SSR/jsdom).
- `src/app/features/settings/components/local-folder-sync-panel/local-folder-sync-panel.ts` (`L65-L180`):
  - Compute `isMobileEnvironment = computed(() => isMobileOrTouchEnvironment())`.
  - Compute `canShareZipBackup = computed(() => canShareFileType('application/zip', 'pawlum-backup.zip'))` using `@shared/utils/web-share.utils.ts`.
  - Add `isFallbackSharing = signal(false)` and `onFallbackShare()` method that generates the `.ZIP` backup via `DataPortabilityService`, calls `shareBlobFile(blob, filename, title, text)`, handles `'shared' | 'cancelled' | 'unsupported' | 'failed'` gracefully, and emits `statusFeedback` / `errorFeedback`.
  - Register `LucideShare2` from `@core/icons/lucide-icons.ts`.
- `src/app/features/settings/components/local-folder-sync-panel/local-folder-sync-panel.html` (`L41-L78`):
  - In the `@if (!folderSync.isSupported())` card:
    - Display mobile-specific title & explanation when `isMobileEnvironment()` is `true` (explicitly noting that Android/iOS browsers — including Brave and Chrome mobile — do not expose persistent folder access yet, and recommending Download or Share `.ZIP` to Drive/Nextcloud/Syncthing/Files).
    - Display desktop-specific explanation when `isMobileEnvironment()` is `false` (noting that Firefox/Safari desktop do not support the File System Access API yet, while Chromium desktop browsers — Chrome, Edge, Brave — do).
    - Render symmetric fallback actions:
      - When `canShareZipBackup()` is `true`: `grid grid-cols-1 gap-2 sm:grid-cols-2` with both **"Share .ZIP backup"** (primary accent on mobile) and **"Download .ZIP backup now"** (`min-h-[44px] w-full`).
      - Otherwise: full-width on mobile (`w-full sm:w-auto`) **"Download .ZIP backup now"**.
- `src/app/core/i18n/domains/settings/settings-folder-sync.i18n.ts` (`L1-L131`) and `src/app/core/i18n/domains/settings/settings-folder-sync.en.i18n.ts`:
  - Add matching `es` and `en` keys: `unsupportedMobileTitle`, `unsupportedMobileDescription`, `fallbackShareBtn`, `fallbackShareSuccess`, `fallbackShareError`.

---

## Requirements & Guardrails

- 100% `es`/`en` i18n parity; keep `EN_*` strictly inside `*.en.i18n.ts` (lazy-loaded).
- Honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` on any loading spinner/transition.
- Treat `AbortError` (`'cancelled'` from `shareBlobFile`) as a silent user dismissal (never show an error banner).
- Touch targets `>= 44x44px` and symmetrical full-width buttons down to `320px`.
- Update `local-folder-sync.utils.spec.ts` and `local-folder-sync-panel.spec.ts` for mobile vs desktop copy and Web Share `.ZIP` flow.

---

## Verification

- `npm run test:file -- src/app/features/settings/utils/local-folder-sync.utils.spec.ts`
- `npm run test:file -- src/app/features/settings/components/local-folder-sync-panel/local-folder-sync-panel.spec.ts`
- `npm run verify:fast:quiet`
