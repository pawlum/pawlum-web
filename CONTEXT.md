# Pawlum Source Map

Pawlum is a bilingual local-first Angular PWA. Library data is stored in IndexedDB v10 with a localStorage fallback where supported. See [Architecture Notes](docs/ARCHITECTURE.md) for decisions and detailed source paths, and [Project Rules](AGENTS.md) for constraints and closeout steps.

| Area                                         | Start here                                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell, routing and languages             | `src/app/app.config.ts`, `src/app/app.routes.ts`, `src/app/app.ts`, `src/app/core/i18n/`                                                                 |
| PWA, deployment and asset caching            | `ngsw-config.json`, `public/manifest.webmanifest`, `src/app/core/services/pwa-lifecycle.service.ts`, `.github/workflows/deploy.yml`, `tests/pwa/`        |
| Storage, preferences and background jobs     | `src/app/core/services/` (StorageAdapter, AppPreferences, BackgroundTask), `src/app/core/models/`                                                        |
| Library data, logs and sagas                 | `src/app/domain/books/`, `src/app/domain/series/`                                                                                                        |
| Catalog, covers and scrolling                | `src/app/features/books/`, `src/app/features/series/`, `src/app/core/services/scroll-activity.service.ts`, `src/app/core/services/cover-blob.service.ts` |
| Reader and audiobooks                        | `src/app/features/reader/`, `src/app/features/audiobook/`                                                                                                |
| Dashboard, discovery and analytics           | `src/app/features/dashboard/`, `src/app/features/explore/`, `src/app/features/analytics/`                                                                |
| Settings, portability and local file imports | `src/app/features/settings/`, `src/app/core/schemas/app-preferences.schema.ts`                                                                           |
| Shared UI, themes and sheets                 | `src/app/shared/`, `src/styles/`, [Design System](docs/DESIGN_SYSTEM.md)                                                                                 |
| Verification                                 | `scripts/verify-quiet.mjs`, `tests/e2e/`, `tests/perf/`, `src/app/perf/`                                                                                 |

## Phase Planning

1. **Discovery:** For a `/grill-me` interview, ask questions in Spanish using the current client's question mechanism and identify the recommended option when there is a trade-off.
2. **Specifications:** Write the phase index and atomic task files under `docs/tasks/`. Give each task a `## Target Files & Line Pointers` section with the relevant files or symbols, the expected behavior, and verification criteria.
3. **Closeout:** Follow [the project rules](AGENTS.md#2-core-rules) for task checkoffs, phase documentation, versioning, and integration.
