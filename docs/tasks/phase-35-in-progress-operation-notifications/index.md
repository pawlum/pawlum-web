# Phase 35: In-Progress Operation Notifications & Background Task Center

- **Status:** Future Roadmap Concept (Pending `/grill-me`)
- **Primary Goal:** Provide non-blocking, accessible status and progress notifications for long-running Local-First operations (such as bulk imports, `.ZIP` backups/restores, local folder sync snapshots, audiobook/eBook processing, and client-side format conversions) so users can continue browsing and reading seamlessly while heavy work completes in the background.

---

## Captured Ideas & Design Principles

1. **Unified Background Operation Queue:**
   - Centralize long-running async jobs into a lightweight reactive store (Angular Signals) tracking operation `id`, label, category, deterministic progress (`0–100%`) or indeterminate state, elapsed status, cancellability (`AbortController` where supported), and completion/error outcomes.
2. **Non-Blocking Floating Status Pill / Panel:**
   - Render a discreet, theme-aware progress indicator that never blocks navigation or covers the mobile dock, `<app-top-header>`, or `<app-reading-familiar>`.
   - Expandable detail drawer/popover showing active, recently completed, and failed tasks with actionable controls (**Cancel**, **Retry**, **Open result**, or **Dismiss**).
3. **Full Integration with Existing & New Pipelines:**
   - Wire into `.ZIP` backup export/import, encrypted backup pack/unpack, bulk book/metadata imports, Local Folder Sync snapshots, Phase 33 audiobook import/transcoding jobs, and Phase 34 Web Worker format conversions.
4. **Accessibility, Settings & Reduced-Motion Governance (Rule 11):**
   - Announce key state transitions (`started`, `completed`, `failed`) politely via `aria-live="polite"`.
   - Honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` on all progress indicators and transitions.
   - Keep mobile touch targets `>= 44×44px` with zero horizontal overflow down to `320px`.

---

## Open Design Questions (For `/grill-me`)

- Exact placement of the compact status pill on desktop vs. mobile (clearing `<app-reading-familiar>` and `<app-bottom-nav>`).
- Optional `/settings` toggle for auto-dismiss timing of completed operations vs. keeping a brief history.
- Whether native OS/PWA notifications should be offered strictly opt-in when a long operation finishes while the tab is backgrounded.
