# Task 29F.4: Export Filenames Rebrand (`pawlum-*`) & Header/Dock GitHub Button Removal

- **Parent Phase:** [Phase 29F](index.md)
- **Recommended Model:** Gemini Helium (Medium) — Mechanical filename & template cleanup + unit test updates

---

## 1. Objective

Remove all legacy `bookstack-*` prefixes from user-facing exported filenames (replacing them with `pawlum-*` while preserving dates, suffixes, and backward-compatible import support), and remove the redundant GitHub button from the desktop sidebar/dock and mobile overflow menu so `/about` remains the single clean home for repository links.

---

## 2. Target Files & Line Pointers

- **Export filenames:**
  - `src/app/features/settings/services/data-portability.service.ts` (L115–L230: all 8 `this.download(...)` prefixes)
  - `src/app/features/settings/services/data-portability.service.spec.ts`
  - `src/app/features/settings/components/settings-advanced-section/settings-advanced-section.ts` (L317 `bookstack-diagnostics-${dateStamp}.json`)
  - `src/app/features/analytics/utils/reading-card-export.utils.ts` (L180 `bookstack-stats-${slug}${styleSuffix}.png`)
  - `src/app/features/analytics/utils/reading-card-export.utils.spec.ts` & `reading-card-preview-modal.spec.ts`
  - `src/app/features/books/utils/quote-card-export.utils.ts` (L451 comment, L477 `bookstack-quote-${slug}-${styleId}-${ratioSlug}.png`)
  - `src/app/features/books/utils/quote-card-export.utils.spec.ts` (if present)
- **Header/Dock GitHub removal & brand tooltip fix:**
  - `src/app/core/components/sidebar/sidebar.html` (L103, L266–L289 vertical GitHub button; L334 `title="BookStack"` → `title="Pawlum"`; L393, L492–L500 horizontal GitHub button)
  - `src/app/core/components/sidebar/sidebar.ts` (L78 `Github`, L232–L235 `openGitHub()` + unused `LucideGitBranch` import if no longer used)
  - `src/app/core/components/sidebar/sidebar.spec.ts`
  - `src/app/core/components/bottom-nav/bottom-nav.html` (L94–L107 mobile overflow menu GitHub button)
  - `src/app/core/components/bottom-nav/bottom-nav.ts` (L70 `Github`, L141–L144 `openGitHub()` + unused import)
  - `src/app/core/components/bottom-nav/bottom-nav.spec.ts`

---

## 3. Implementation Specification

1. **Rebrand Export Filenames (`bookstack-*` → `pawlum-*`):**
   - `data-portability.service.ts`:
     - `'bookstack-backup-full'` → `'pawlum-backup-full'`
     - `'bookstack-backup-light'` → `'pawlum-backup-light'`
     - `'bookstack-bundle'` → `'pawlum-bundle'`
     - `'bookstack-ebooks-library'` → `'pawlum-ebooks-library'`
     - `'bookstack-backup-encrypted'` → `'pawlum-backup-encrypted'`
     - `'bookstack-bundle-encrypted'` → `'pawlum-bundle-encrypted'`
     - `'bookstack-catalog'` → `'pawlum-catalog'`
     - `'bookstack-goodreads-export'` → `'pawlum-goodreads-export'`
   - `settings-advanced-section.ts`:
     - `` `pawlum-diagnostics-${dateStamp}.json` ``
   - `reading-card-export.utils.ts`:
     - `` `pawlum-stats-${slug}${styleSuffix}.png` ``
   - `quote-card-export.utils.ts`:
     - `` `pawlum-quote-${slug}-${styleId}-${ratioSlug}.png` ``
   - **Backward-Compatibility Guard (DO NOT CHANGE):** Keep IndexedDB name `bookstackDB`, `localStorage` keys, `BroadcastChannel('bookstack-sync')`, and backup envelope schema constants (`app: 'BookStack'`, `format: 'bookstack-encrypted-backup'`) untouched so existing user data and legacy backups continue to import seamlessly.
2. **Remove GitHub Button from Desktop & Mobile Shell:**
   - Remove the GitHub `<button>` from both vertical and horizontal layouts in `sidebar.html` and from the overflow popover in `bottom-nav.html`.
   - Remove unused `Github` property, `openGitHub()` method, and unused `LucideGitBranch` imports from `sidebar.ts` and `bottom-nav.ts` (keep `LucideGitBranch` in `lucide-icons.ts` if still used elsewhere, e.g. `/about`).
   - Update `title="BookStack"` → `title="Pawlum"` on line 334 of `sidebar.html`.
   - Keep `/about` GitHub repository & community links completely intact.

---

## 4. Acceptance Criteria & Tests

- [ ] Zero user-facing exported files contain `bookstack` in their default download filename; all start with `pawlum-` and retain date/format suffixes.
- [ ] Legacy `bookstack-*.json` / `.zip` / `.enc.json` files still import without error.
- [ ] Desktop sidebar (vertical & horizontal dock) and mobile bottom-nav overflow menu no longer render a GitHub button.
- [ ] `/about` still displays the GitHub repository link.
- [ ] Updated unit/component specs pass via `npm run test:file -- <spec-path>`.
