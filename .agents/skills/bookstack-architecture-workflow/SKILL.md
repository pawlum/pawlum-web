---
name: bookstack-architecture-workflow
description: On-demand code recipes for Angular 22+ Signals, Zod runtime schemas, IndexedDB StorageAdapter patterns, and i18n dictionary extension. Activate when implementing new services, schemas, or domain i18n changes.
---

# Pawlum Architecture Recipes (On-Demand Reference)

> Core invariants are already loaded in `AGENTS.md`. Use this skill strictly for implementation patterns and checklists.

## 1. Signal Service & Zod Persistence Pattern

- **State Exposure:** Hold private mutable state (`private readonly _items = signal<T[]>([])`) and expose `readonly items = this._items.asReadonly()` plus `computed()` projections.
- **Zod Boundary:** Parse every `StorageAdapterService` read or external import with `safeParse()` before writing into signals. Filter or reject invalid records without throwing unhandled exceptions.
- **Cover URL Guard:** Always validate external/data cover URLs via `isSafeCoverUrl` (`src/app/domain/books/schemas/book.schema.ts`) to block `javascript:` and `data:text/html` payloads.

## 2. Adding i18n Keys Checklist

When adding UI copy:

1. Find the owning dictionary and typed translation contract. The main contract lives in `src/app/core/i18n/i18n.types.ts`.
2. Add the Spanish default and English mirror strings in the owning domain files, such as `src/app/core/i18n/domains/books.i18n.ts` and `books.en.i18n.ts`. Preserve key and placeholder parity.
3. Format dates and months via `src/app/core/utils/date-formatter.ts`.

For task completion and phase closeout, follow [the project rules](../../../AGENTS.md#2-core-rules).
