# Task 29A.3: MIME-Aware Web Share Fix for `.json` Snapshots & Local eBooks

## Goal

Fix the error thrown when attempting to share a portable `.json` book/saga snapshot or a local eBook file inside `EntityShareModalComponent`. Detect real per-MIME browser support via `navigator.canShare({ files })`, hide unsupported native share buttons, promote **Download** to primary CTA, and add a **Copy JSON** action for snapshots.

## Target Files & Line Pointers

- `src/app/shared/utils/web-share.utils.ts` (`L10-L80` — add `canShareMimeType(mimeType, filename)` helper)
- `src/app/shared/utils/web-share.utils.spec.ts`
- `src/app/shared/components/entity-share-modal/entity-share-modal.ts` (`L107-L108`, `L298-L370`)
- `src/app/shared/components/entity-share-modal/entity-share-modal.html` (`L318-L390`)
- `src/app/shared/components/entity-share-modal/entity-share-modal.spec.ts`
- `src/app/core/i18n/domains/entity-share.i18n.ts` (`copyJsonAction`, `feedbackJsonCopied`, `ebookDownloadFallbackNotice`)

## Requirements

1. **Real MIME-Aware Support Probing (`web-share.utils.ts`):**
   - Add `canShareFileType(mimeType: string, sampleFilename: string): boolean` that constructs `new File(['x'], sampleFilename, { type: mimeType })` and returns `canShareFiles([probe])`.
   - Keep `canShareFiles()` for image/PNG checks (`image/png`).
   - In `EntityShareModalComponent`, compute separate flags:
     - `canShareCardPng = canShareFileType('image/png', 'card.png')`
     - `canShareSnapshotJson = canShareFileType('application/json', 'snapshot.json')`
     - `canShareLocalEbook = computed(() => ...)` probing the actual attached book's `mimeType` and `fileName` (e.g., `application/epub+zip`, `book.epub`).
2. **Portable `.json` Snapshot Tab Fixes:**
   - Only render `[data-testid="entity-share-snapshot-share-btn"]` when `canShareSnapshotJson` is `true`.
   - When `canShareSnapshotJson` is `false` (standard Chromium/Safari security allowlist), promote **Download `.json`** (`entity-share-snapshot-download-btn`) to primary accent styling (`bg-accent text-white`).
   - Add a **Copy JSON** button (`data-testid="entity-share-snapshot-copy-btn"`) using `copyTextToClipboard(JSON.stringify(snapshot, null, 2))` so users can paste/send snapshots directly over messaging apps.
   - If `shareSnapshot()` ever returns `'unsupported'`, automatically fall back to `downloadSnapshot()` with positive download feedback instead of silently failing or showing an error.
3. **Local eBook Tab Fixes:**
   - Only render `[data-testid="entity-share-ebook-share-btn"]` when `canShareLocalEbook()` is `true`.
   - When `canShareLocalEbook()` is `false`, promote **Download eBook** (`entity-share-ebook-download-btn`) to primary accent styling (`bg-accent text-white`) — zero confusing share errors.
   - If `canShareLocalEbook()` is `true`, pre-warm or handle `NotAllowedError` / `'unsupported'` gracefully by falling back to `downloadBlobFile()` instead of showing a red error banner.

## Acceptance Criteria

- [ ] Clicking actions in the Snapshot tab never shows an unhandled share error on desktop or mobile browsers.
- [ ] **Copy JSON** copies valid Zod-parseable snapshot JSON to clipboard and displays positive status feedback.
- [ ] Clicking actions in the Local eBook tab downloads cleanly without error when OS/browser blocks `.epub`/`.cbz`/`.mobi` Web Share MIME types.
- [ ] Unit tests in `web-share.utils.spec.ts` and `entity-share-modal.spec.ts` verify MIME probing, fallback behavior, and Copy JSON.
