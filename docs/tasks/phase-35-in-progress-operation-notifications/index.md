# Phase 35: In-Progress Operation Notifications & Background Task Center

- **Status:** Completed — Split into **Phase 35A (Completed)** & **Phase 35B (Completed)** under `v3.6.0` (no version bump)
- **Sub-Phases:**
  1. **[Phase 35A: Background Task Engine, Non-Blocking Shell UI & Settings Governance](../phase-35-background-tasks-sheets-and-hardening/phase-35a-background-task-engine-shell-and-settings/index.md)** — _Completed._ Core `BackgroundTaskService`, opt-in Web Notifications API (`document.hidden`), `/settings?tab=general` preferences, `<app-top-header>` pill + floating fallback on headerless routes, and `@defer` desktop popover / mobile GPU bottom-sheet.
  2. **[Phase 35B: Full Pipeline Integration & Backgroundable Format Converter](../phase-35-background-tasks-sheets-and-hardening/phase-35b-pipeline-integrations-and-background-converter/index.md)** — _Completed._ Minimizable background eBook converter with direct Download/Replace actions, plus full wiring into `.ZIP`/encrypted backups, Local Folder Sync, Metadata/Cover Enrichment, Kobo/KOReader eReader Import, and Audiobook Attach/Storage.
- **Post-Phase 35 Plan:** Run a dedicated **Pre-Release Performance, Bundle & Hardening Sweep** (`.agents/skills/periodic-project-hardening/SKILL.md`) before releasing **`v3.6.0`** publicly to `main`.
