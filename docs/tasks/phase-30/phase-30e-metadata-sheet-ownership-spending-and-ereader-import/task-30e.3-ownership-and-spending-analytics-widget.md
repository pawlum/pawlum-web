# Task 30E.3: Ownership & Book Purchase Spending Analytics Widget (`/stats`)

## Objective

Add a dedicated **Ownership & Reading Spend** Bento widget to `/stats` (`AnalyticsService` + `ANALYTICS_WIDGET_REGISTRY`) showing owned vs. borrowed/wishlist/unowned breakdown and currency-safe period & all-time purchase spending metrics.

---

## Target Files & Line Pointers

- `src/app/core/models/analytics-layout.model.ts` (`L1-L217`) — Register `'ownership-spending'` in `ANALYTICS_WIDGET_IDS`, `ANALYTICS_WIDGET_REGISTRY` (`defaultVisible: true`, `defaultSpan: 'full'`, `allowSpanToggle: true`), and built-in presets (`editorial` & `deep-data` visible; `minimalist` hidden by default).
- `src/app/core/schemas/analytics-layout.schema.ts` — Ensure existing persisted user layouts cleanly append `'ownership-spending'` without corrupting custom widget orders.
- `src/app/features/analytics/models/analytics.model.ts` — Add `OwnershipBreakdownItem`, `CurrencySpendSummary`, `SpendTimelinePoint`, and `OwnershipSpendingSummary` interfaces.
- `src/app/features/analytics/utils/analytics-spending.utils.ts` (new) — Pure computation helpers for ownership distribution and currency-grouped spending analytics.
- `src/app/features/analytics/services/analytics.service.ts` (`L1-L442`) — Expose `readonly ownershipSpending = computed<OwnershipSpendingSummary>(...)`.
- `src/app/features/analytics/components/widgets/ownership-spending-widget/` (new: `.ts`, `.html`, `.spec.ts`) — Modular Bento widget displaying ownership distribution pills/bars, currency selector (when >1 currency exists), period vs. all-time spend KPIs, avg cost per book & per page, and spend bar strip.
- `src/app/features/analytics/pages/stats-page/stats-page.ts` & `stats-page.html` (`L97-L220`) — Add `@case ('ownership-spending')` wrapped in `@defer (on viewport)`.
- `src/app/core/i18n/domains/stats/` (`es` & `en`) — Add bilingual widget title (`stats.widgets['ownership-spending']`) and all ownership/spending labels & empty-state copy.

---

## Implementation Requirements

1. **Pure Spending & Ownership Engine (`analytics-spending.utils.ts`):**
   - **Ownership Breakdown:** Count books across `'owned'`, `'borrowed'`, `'wishlist'`, `'unowned'`, and `'unspecified'` (excluding `discarded` books to match `/stats` conventions).
   - **Currency Isolation:** Group every book with `purchasePrice !== undefined && purchasePrice > 0` by `purchaseCurrency ?? defaultPurchaseCurrency`. Never sum across different currencies. Order currencies with the user's `defaultPurchaseCurrency` first (if present), then descending by book count.
   - **Period Attribution:** Attribute a purchase to the active `/stats` period window using `book.purchaseDate` when present; if `purchaseDate` is omitted, fall back to `book.createdAt.slice(0, 10)` and increment `estimatedDateCount` so the widget can display a subtle `"estimated date"` hint.
   - **Metrics per Currency:**
     - `periodSpend`, `periodBooksCount`
     - `allTimeSpend`, `allTimeBooksCount`
     - `averageCostPerBook` (`allTimeSpend / allTimeBooksCount`)
     - `averageCostPerPage` (`allTimeSpend / totalPagesOfPricedBooks`, `null` if 0 pages)
     - `timeline`: monthly buckets (for current/specific year or last 12m) or yearly buckets (for all-time) with spend totals.
2. **Widget UI (`OwnershipSpendingWidgetComponent`):**
   - Use memoized currency formatting (`Intl.NumberFormat` cached in a helper — never `new Intl.*` inside templates or `computed()` loops).
   - When multiple currencies exist in the library, display a compact accessible currency pill switcher (`EUR`, `USD`, ...).
   - When no books have ownership or price data yet, render a clean, helpful empty state explaining how to log ownership/price in a book's **Advanced** tab.
   - Responsive Bento design with zero horizontal overflow from `320px` to `1280px+`, `tabular-nums` on all monetary values, and strict `reducedMotion` guards.
3. **Tests:**
   - `analytics-spending.utils.spec.ts`: multi-currency separation, `purchaseDate` vs. `createdAt` fallback, `discarded` exclusion, zero-price / empty-library edge cases, avg cost per book & per page accuracy.
   - `ownership-spending-widget.spec.ts`: empty state, single currency, multi-currency switcher, ownership breakdown rendering, and preset visibility.

---

## Acceptance Criteria

- `'ownership-spending'` appears in `/stats`, supports drag/reorder/hide/span toggle in Edit Mode, and preserves existing custom layouts.
- Spending totals are strictly grouped per currency with accurate period/all-time/per-book/per-page figures.
- `npm run test:file` on affected specs and `npm run verify:fast:quiet` pass.
