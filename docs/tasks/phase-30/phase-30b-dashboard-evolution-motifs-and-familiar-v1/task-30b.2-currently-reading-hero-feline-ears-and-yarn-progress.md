# Task 30B.2: Currently Reading Hero — Subtle Ear Frame & Yarn-Ball Progress Bar

## Objective

Enhance `CurrentlyReadingHeroComponent` with tasteful theme-driven craftsmanship under the `feline` pack—a subtle **top-edge cat-ear silhouette** integrated seamlessly into the hero card border and a **yarn-ball & thread progress bar**—while keeping `editorial` and `minimal` 100% sleek and distraction-free (and excluding any oversized perched cat illustration on top of the card).

---

## Target Files & Line Pointers

- `src/app/features/dashboard/components/currently-reading-hero/currently-reading-hero.ts` (`L1-L160`), `currently-reading-hero.html` (`L1-L478`), `currently-reading-hero.spec.ts` (`L1-L398`) — Inject `ThemeService` (`isFelineTheme = computed(() => this.themeService.themePack() === 'feline')`) and conditionally render:
  1. **Top-Edge Ear Accent (`aria-hidden="true"`):** Two small, refined rounded-triangle SVG ear peaks integrated cleanly along the top-left border of the hero card, inheriting `var(--surface-card)` fill and `var(--border-subtle)` stroke so they feel sculpted into the card frame rather than pasted on.
  2. **Yarn-Ball & Thread Progress Bar:** In `feline`, render a warm woven-thread track fill (`--accent-primary`) terminating in a small, crisp SVG **yarn ball** positioned at `[style.left.%]="progressPercent()"` (clamped safely `0%–100%` so it never overflows the container at `0%` or `100%`). In `editorial` and `minimal`, keep the standard minimalist progress bar.
- `src/styles/themes/feline.theme.css` — Add clean CSS helper classes for the subtle yarn-thread stripe pattern and optional gentle roll transition (strictly neutralized under `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`).

---

## Implementation Requirements

1. **Strict Visual Restraint:**
   - Do **not** add a cat illustration sitting on the hero card or speech bubble (all companion messaging belongs exclusively to the single discreet Familiar in Task 30B.4).
   - Keep `CurrentlyReadingHeroComponent` under the `400`-line readability guideline by extracting small pure SVG sub-templates/components if needed (e.g., `yarn-progress-bar.component.ts`).
2. **Adaptive Cover Tint & Reduced Motion Governance (Rule 11):**
   - Preserve `--book-tint` adaptive wash and neutral fallback when `adaptiveCoverTint` is disabled.
   - Zero horizontal overflow at `320px` even at `0%` and `100%` progress; yarn-ball SVG never triggers horizontal scrollbars.
   - Maintain `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"` on the progress bar across all themes.
3. **Tests:**
   - Extend `currently-reading-hero.spec.ts` to verify ear accent and yarn-ball progress indicator appear only when `themePack === 'feline'`, remain absent in `editorial`/`minimal`, clamp cleanly at `0%` and `100%`, and preserve ARIA progressbar attributes.

---

## Acceptance Criteria

- Switching to `feline` reveals the sculpted top-edge ear border and yarn-ball progress bar on Currently Reading; switching back to `editorial` or `minimal` restores pure minimalist styling immediately.
- `npm run test:file -- src/app/features/dashboard/components/currently-reading-hero/currently-reading-hero.spec.ts` and `npm run verify:fast:quiet` pass.
