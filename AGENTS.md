# AGENTS.md - Project Protocols & Agent Operating System

> Language: English | [Leer en Español](README.es.md)

## 1. Project Mission

Build and maintain **Pawlum**, a minimalist, visual, private, **Local-First** reading tracker, saga manager, session logger, and analytics PWA using **Angular 22+**, **TypeScript (strict)**, **Tailwind CSS v4**, **Vitest**, and **Playwright**.

## 2. Core Rules

1. **Language:** Source code, identifiers, comments, commits, PRs, skills, and `docs/` strictly in **English**. End-user UI strings default to **Spanish (`es`)** via `src/app/core/i18n/` (`README.es.md` is the sole Spanish doc mirror).
2. **SSOT & Strict Typing:** Domain models/bounds live in `src/app/domain/books/models/book.model.ts` and `src/app/features/books/models/catalog-filter.model.ts`. Validate persistent/external data with **Zod** schemas. **NO `any`** (use explicit types/generics/`unknown`) and **NO `// TODO`** or mocked implementations.
3. **Two-Tier Doc Sync:**
   - **Tier 1 (Per-Task):** Mark `[x]` in `docs/tasks/phase-XX-<name>/index.md` only (update `CONTEXT.md` only if new files/services were added). Do NOT edit `README*.md`, `docs/TASKS.md`, or `docs/DESIGN_SYSTEM.md` on intermediate subtasks.
   - **Tier 2 (Phase Closeout):** Apply Rule 10, mark the phase index as `Completed`, move the phase to `docs/COMPLETED_PHASES.md`, promote the next phase when applicable, remove completed milestones from `docs/ROADMAP.md`, and sync `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, and `README.es.md`. Apply Rule 5 for integration and branch cleanup.
4. **Tests:** Every feature/service/pipe/component requires Vitest + TestBed unit/component tests. Every bug fix requires a regression test. UI/navigation/responsive/flow changes require Playwright E2E (`tests/e2e/`). Load [angular-testing-qa](.agents/skills/angular-testing-qa/SKILL.md) when writing or debugging complex tests.
   For every task, update the exact existing tests affected by intentional behavior changes, investigate failures for implementation defects, and pass the applicable targeted tests and full verification gate before marking the task complete. Never weaken assertions merely to make a test pass.
5. **Branching & Releases:** Use `develop` for integration and `main` for production on GitHub Pages. When all phase tasks are complete and required checks pass without warnings, automatically close the phase, commit and push it, integrate it directly into `develop`, push `develop`, and delete the verified merged phase branch locally and remotely without asking again. Load [release-lifecycle](.agents/skills/release-lifecycle/SKILL.md) for integration, an authorized release, or authorized cleanup. During planning, inspect branch state as needed. This standing instruction authorizes cleanup of the completed phase branch, including remote deletion after verifying both tips are merged. Never force-delete (`-D`) or delete `main`/`develop`.
6. **Verification Gate:** Iterate with `npm run test:file -- <spec-path>`. Before commit, run `npm run verify:quiet` (auto-fixes format/lint, runs `check`+`lint`+`format`+`test`+`build` in ~6 lines). Run `npm run test:e2e` for UI/layout/flow changes.
7. **Mobile & WCAG 2.1 AA:** Zero horizontal overflow down to `320px–375px`, touch targets `>= 44x44px`, `100dvh` safety, full keyboard/a11y. Load `.agents/skills/responsive-mobile-design/SKILL.md` for complex layouts/modals.
8. **Context & Skills:** Use `CONTEXT.md` as a source map when needed; search for relevant symbols and read only the relevant sections and source ranges. Read `docs/TASKS.md` to locate the active phase when the task does not identify it, the relevant phase index and atomic spec for planned work, `docs/DESIGN_SYSTEM.md` for affected UI/design rules, and `docs/ROADMAP.md` for roadmap or phase planning. Load skills only when their trigger applies. Do not routinely read these documents in full. Load [bookstack-architecture-workflow](.agents/skills/bookstack-architecture-workflow/SKILL.md) for new services, schemas, or domain i18n changes. Load [concise-mode](.agents/skills/concise-mode/SKILL.md) for mechanical tasks.
9. **Periodic Hardening:** On milestone sweeps or user request, load `.agents/skills/periodic-project-hardening/SKILL.md`.
10. **Semantic Versioning:** Bump `package.json` and `package-lock.json` for completed phases, features, and user-facing fixes using `npm version <patch|minor|major> --no-git-tag-version`. When the approved plan assigns work to a shared release and both files already contain its target version, keep that version through closeout. For example, Phases 35D–35H share the existing `3.6.0` version. `/about` reads its displayed version from `package.json`.
11. **Settings & Reduced-Motion Governance:** Before adding user-facing features/effects, evaluate whether `/settings` needs a toggle/control (persist via `AppPreferencesService` + Zod, expose in right tab, register in `SETTINGS_SEARCH_ENTRIES`, translate `es`/`en`). Every animation, transition, hover transform, or tint effect MUST honor `html[data-reduced-motion='reduce']`, `@media (prefers-reduced-motion: reduce)`, `adaptiveCoverTint`, and `offlineMode` where applicable.
12. **Living Guardrails:** When fixing easily regressed DevTools, CSP, IndexedDB, portability, bundle, or runtime issues, add a 1-line rule to Section 6 (and update `periodic-project-hardening` if relevant) plus a regression test.
13. **Autonomous Phase Splitting:** When planning or documenting a complex phase where splitting it into cohesive sub-phases (`XXA`/`XXB`, ~2–4 atomic tasks each under `docs/tasks/phase-XX/`) improves reasoning quality, architectural isolation, and token efficiency, perform the split autonomously without asking first (sharing the same target version when appropriate).

## 3. Model Routing

### Codex

| Work in Pawlum                                                                            | Recommended Codex model                            |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Mechanical edits, translations, checkboxes, and small documentation changes               | **GPT-6.1 Terra (Low or Medium)**                  |
| Implement a bounded spec with named files, acceptance criteria, and tests                 | **GPT-6.1 Terra (Medium)**                         |
| Analyze a scoped problem, plan a phase, or synchronize phase documentation                | **GPT-6.2 Sol (Medium)**                           |
| Resolve an ambiguous architecture decision, difficult regression, or cross-cutting change | **GPT-6.2 Sol (High)** when Medium is insufficient |
| Diagnose a system-wide problem that remains unresolved                                    | **GPT-6.3 Astra (High)** as an escalation          |

Start with the lowest suitable effort and escalate when ambiguity, risk, or failed attempts justify it. Existing phase model recommendations are advisory historical guidance; reassess each task against this table and its actual scope rather than automatically using High.

- **Before each new task** in every Pawlum conversation, open with one line naming the recommended model, reasoning effort, and why it fits. Repeat at a planning-to-implementation handoff or when the user starts a different task. Consider the phase index's `Recommended Codex Model` as task-specific historical guidance alongside the routing table above. In new phase specs, record the executor recommendation alongside the existing Antigravity guidance.
- **At the end of each completed task response**, recommend the model and reasoning effort for the next likely task. When useful, provide alternatives for the user's likely choices. For example, recommend **GPT-6.1 Terra (Medium)** for a documentation commit or the phase index's executor for the next implementation task.
- **Keep the handoff concrete.** Phase planning should identify target files, changes, invariants, verification, and acceptance criteria. Once the spec is approved, route each implementation task by its risk and scope. If it exposes an unresolved architectural decision, recommend the deep-analysis model for that decision and use the updated spec to resume implementation.
- **Use the Codex picker** under the composer or `/model` in the CLI to set the model and effort. The recommendation is advisory. If Terra is unavailable, use **GPT-6.2 Sol (Medium)** for bounded execution. If Astra is unavailable, use **GPT-6.2 Sol (High)** for deep analysis. Compare usage at **Standard** speed.
- **Quota:** Actual allowance depends on the plan, model, effort, context, caching, and work performed. Compare representative tasks at Standard speed and adjust routing based on observed quality, time, and usage.

## 4. Iteration Loop

`[Targeted Spec] -> [Minimal Edit + Tests] -> [npm run verify:quiet] -> [Two-Tier Doc Sync] -> [Semantic Commit]`

Use Conventional Commits (`feat`, `fix`, `refactor`, `test`, `docs`, `style`, `chore`).

Commit each completed and verified task on the appropriate working branch as part of the task, unless the user asks to defer or skip the commit. Preserve unrelated work when staging.

## 5. Angular 22+ Invariants

- **Components:** Standalone `OnPush`, native `@if`/`@for (track ...)`/`@switch` (never `*ngIf`/`*ngFor`).
- **Reactivity:** `signal()`, `computed()`, `effect()`, `input()`, `output()`, `model()`, `viewChild()`. No `BehaviorSubject` for UI/service state; never mutate signals in place.
- **DI & Host:** `inject()` and `host: { ... }` only (never `@HostBinding`/`@HostListener`).
- **Style & Media:** Tailwind v4 with `[class]`/`[style]` (never `ngClass`/`ngStyle`/`transition-all`). Dynamic/base64 `<img>` uses `loading="lazy" decoding="async"`.
- **Persistence:** `IndexedDB` primary + `LocalStorage` fallback + `QuotaExceededError` handling via `StorageAdapterService`.

## 6. Anti-Regression Guardrails

Follow the [engineering guardrails](docs/ENGINEERING_GUARDRAILS.md) for touched areas. Before changing storage, import/export, the reader, network behavior, the shell, or catalog performance, read the matching rules there.

- Keep initial production output below 850 kB with zero warnings at phase closeout. Keep feature translations and Settings Search lazy.
- Preserve first-use offline routes and reader assets. Run the production PWA smoke suite when touching cache policy, deployment, or the update flow.
- Keep layer boundaries enforced by ESLint. Core cannot depend on domain, shared or features. Domain cannot depend on shared or features. Shared can use domain services and types, and cannot depend on features.

## 7. Key Scripts

- `npm run verify:quiet` — Default pre-commit gate (`check`+`lint`+`format`+`test`+`build`, compact output). It suppresses output from successful steps. When a task has a bundle size or warning gate, also run the production build with visible output and read `Initial total` and any warnings. Use `dist/pawlum/browser-stats.json` from `--stats-json` to trace module contributions.
- `npm run verify:fast:quiet` — Fast gate without production build.
- `npm run test:file -- <spec-path>` — Single Vitest spec, zero noise.
- `npm run test:e2e` — Playwright E2E suite.
- `npm run test:perf` / `npm run test:e2e:perf` — Opt-in synthetic micro-benchmarks / `--workers=1` browser stress & CDP telemetry.
- `npm run verify` / `npm run verify:fast` — Verbose CI gates.
- `npm run test:e2e:pwa` — Production PWA smoke in Chromium and WebKit, served at the Pages base path.
