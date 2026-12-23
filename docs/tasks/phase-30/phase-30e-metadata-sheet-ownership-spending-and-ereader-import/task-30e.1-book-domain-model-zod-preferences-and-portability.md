# Task 30E.1: Extended Book Domain Model, Zod Schemas, Currency Preference & Full Portability

## Objective

Extend Pawlum's core `Book` domain model, Zod v4 runtime validation, `/settings` preferences (`defaultPurchaseCurrency`), and CSV/JSON/`.ZIP` portability layer with backward-compatible publishing, literary classification, ownership, and purchase-tracking fields.

---

## Target Files & Line Pointers

- `src/app/domain/books/models/book.model.ts` (`L49-L120`) — Add `LiteraryCategory`, `BookOwnershipStatus`, `SUPPORTED_PURCHASE_CURRENCIES`, and optional fields on `Book` & `BookCreateDto`: `language`, `translators`, `asin`, `literaryCategory`, `ownershipStatus`, `purchasePrice`, `purchaseCurrency`, `purchaseDate`.
- `src/app/domain/books/schemas/book.schema.ts` (`L10-L125`) — Add `LiteraryCategorySchema`, `BookOwnershipStatusSchema`, ISO-4217 currency regex, and strict `.min()`/`.max()` bounds on `BookSchema`.
- `src/app/core/models/app-preferences.model.ts` (`L69-L156`) — Add `defaultPurchaseCurrency: string` (default `'EUR'`).
- `src/app/core/schemas/app-preferences.schema.ts` (`L46-L283`) — Validate `defaultPurchaseCurrency` (`^[A-Z]{3}$`, fallback `'EUR'`).
- `src/app/features/settings/components/settings-catalog-reading-section/` & `src/app/features/settings/models/settings-navigation-search-entries-core.ts` — Expose Default Purchase Currency selector in `/settings?tab=catalog` and register bilingual search keywords.
- `src/app/features/settings/utils/csv-catalog.utils.ts` (`L24-L287`) — Append `language`, `translators`, `asin`, `literaryCategory`, `ownershipStatus`, `purchasePrice`, `purchaseCurrency`, `purchaseDate`, `totalChapters`, `currentChapter` to `CSV_COLUMNS`, export serializer (with formula-injection neutralization), and CSV importer.
- `src/app/features/settings/schemas/backup.schema.ts` — Ensure `normalizeImportedBookCandidate` preserves and sanitizes all new optional fields cleanly.
- `src/app/core/i18n/domains/settings/` (`es` & `en`) — Add bilingual copy for the Default Purchase Currency setting and search keywords.

---

## Implementation Requirements

1. **Domain Types & Bounds (`book.model.ts` & `book.schema.ts`):**
   - `export type LiteraryCategory = 'fiction' | 'non-fiction';`
   - `export type BookOwnershipStatus = 'owned' | 'borrowed' | 'wishlist' | 'unowned';`
   - `export const SUPPORTED_PURCHASE_CURRENCIES = ['EUR', 'USD', 'GBP', 'MXN', 'ARS', 'COP', 'CLP', 'CAD', 'BRL', 'JPY'] as const;`
   - Zod bounds:
     - `language: z.string().trim().min(1).max(32).optional()`
     - `translators: z.array(z.string().trim().min(1).max(120)).max(15).optional()`
     - `asin: z.string().trim().min(1).max(20).optional()`
     - `literaryCategory: LiteraryCategorySchema.optional()`
     - `ownershipStatus: BookOwnershipStatusSchema.optional()`
     - `purchasePrice: z.number().min(0).max(1_000_000).optional()`
     - `purchaseCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional()`
     - `purchaseDate: z.string().min(10).max(64).regex(ISO_DATE_STRING_REGEX).optional()`
   - All existing stored books without these fields MUST continue parsing with zero migration errors.
2. **Default Currency Preference (`/settings?tab=catalog`):**
   - Persist `defaultPurchaseCurrency` via `AppPreferencesService` (default `'EUR'`), included in `includePreferencesInBackup` and reset in `factoryResetAllData()`.
   - Render using `<app-ui-select>` with accessible `id`/`name` and register in `SETTINGS_SEARCH_ENTRIES`.
3. **Portability Parity:**
   - Update `csv-catalog.utils.ts` to serialize `translators` with `' | '` separator, sanitize all string fields against CSV formula injection (`=`, `+`, `-`, `@`), and parse back into valid `Book` objects.
   - Verify JSON & `.ZIP` backup export/import preserve all new fields losslessly.
4. **Tests:**
   - `book.schema.spec.ts`: valid/invalid bounds for all 8 new fields + backward compatibility with legacy records.
   - `app-preferences.schema.spec.ts`: `defaultPurchaseCurrency` validation & fallback.
   - `csv-catalog.utils.spec.ts`: full CSV round-trip including translators, currency, purchase price/date, and formula-injection sanitization.

---

## Acceptance Criteria

- All 8 new optional `Book` fields validate strictly via Zod v4 and are 100% backward-compatible.
- `defaultPurchaseCurrency` is persisted, searchable in `/settings?tab=catalog`, and localized in `es` and `en`.
- CSV, JSON, and `.ZIP` export/import round-trip every new field cleanly.
- `npm run test:file` on modified specs and `npm run verify:fast:quiet` pass.
