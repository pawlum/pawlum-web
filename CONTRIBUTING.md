# Contributing to Pawlum

Thank you for your interest in contributing to **Pawlum**! Whether you are fixing a typo, reporting a bug, improving accessibility, adding a translation, or building a new Local-First feature, your help is welcome.

---

## Finding Issues to Work On

- Browse issues labeled [`good first issue`](https://github.com/pawlum/pawlum-web/labels/good%20first%20issue) for beginner-friendly tasks.
- Check [`help wanted`](https://github.com/pawlum/pawlum-web/labels/help%20wanted) for prioritized community contributions.
- Want to propose something new? Open a [Feature Request](https://github.com/pawlum/pawlum-web/issues/new/choose) or start a thread in [GitHub Discussions](https://github.com/pawlum/pawlum-web/discussions) before writing large amounts of code so we can align on scope and Local-First design.

---

## Local Environment Setup

**Prerequisites:**

- **Node.js `24.15.0` or later in the Node 24 line** to match CI. The installed Angular version also accepts `^22.22.3` and `>=26.0.0`.
- **npm `11.17.0`** (see `packageManager` in `package.json`)
- Git

**Setup:**

```bash
# 1. Fork the repository on GitHub, then clone your fork
git clone https://github.com/<your-username>/pawlum-web.git
cd pawlum-web

# 2. Install dependencies
npm ci

# 3. Start the local Angular dev server (http://localhost:4200)
npm run dev
```

---

## Branching & Pull Request Workflow

Pawlum uses a **Dual-Branch Strategy** (`main` & `develop`):

- **`develop`**: Primary integration branch for all community Pull Requests (`feat/*`, `fix/*`, `docs/*`, `refactor/*`).
- **`main`**: Production release branch deployed to GitHub Pages via verified Pull Requests from `develop`.

**How to submit a Pull Request:**

1. Create a branch from `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feat/my-improvement
   ```
2. Implement your changes following the engineering standards below.
3. Run the verification gate before committing.
4. Push your branch to your fork and open a Pull Request targeting **`develop`**.

---

## Engineering Standards

- **Angular 22+ Architecture:** Use standalone components with `ChangeDetectionStrategy.OnPush`, Signals (`signal()`, `computed()`, `effect()`, `input()`, `output()`, `viewChild()`), `inject()`, and native Control Flow (`@if`, `@for`, `@switch`).
- **Strict TypeScript:** `any` is strictly forbidden. Use explicit types, generics, or `unknown`, and validate persisted IndexedDB/LocalStorage/backup payloads with **Zod** schemas.
- **English Code & Docs + Bilingual UI (`es` / `en`):**
  - All source identifiers, comments, JSDoc, commit messages, PR descriptions, and `docs/` files MUST be in **English**.
  - User-facing UI strings MUST be added to both Spanish (`es`) and English (`en`) i18n dictionaries under `src/app/core/i18n/`.
- **Settings & Reduced-Motion Governance:**
  - Evaluate whether new user-facing behaviors belong in `/settings` (`AppPreferencesService` + Zod schema + `SETTINGS_SEARCH_ENTRIES`).
  - Honor `html[data-reduced-motion='reduce']` / `prefers-reduced-motion: reduce`, `adaptiveCoverTint`, and `offlineMode` (block external `fetch()` / remote image requests when offline mode is enabled).
- **Mobile-First & WCAG 2.1 AA:** Ensure zero horizontal overflow down to `320px–375px`, touch targets `>= 44x44px`, and full keyboard/screen-reader accessibility.

---

## Commit Convention & Verification Gate

Use **Conventional Commits** (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`), for example:

```text
feat(books): add keyboard shortcut to toggle shelf view
```

Before pushing or opening a PR, run:

```bash
# Runs check, lint, format, unit/component tests, and production build
npm run verify:quiet
```

If your change modifies UI components, navigation, responsive layouts, or multi-step flows, also run Playwright E2E tests:

```bash
npm run test:e2e
```

---

## Repository Labels Sync (Maintainers)

All repository labels are declared in [`.github/labels.yml`](.github/labels.yml). Maintainers can sync them to GitHub using the [GitHub CLI (`gh`)](https://cli.github.com/) with Python:

```bash
python3 -c "
import yaml, subprocess
with open('.github/labels.yml') as f:
    for l in yaml.safe_load(f):
        subprocess.run([
            'gh', 'label', 'create', l['name'],
            '--color', l['color'],
            '--description', l['description'],
            '--force',
        ], check=True)
"
```

---

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all project interactions.
