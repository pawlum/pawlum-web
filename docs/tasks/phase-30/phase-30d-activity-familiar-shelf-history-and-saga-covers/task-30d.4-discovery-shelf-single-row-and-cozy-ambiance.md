# Task 30D.4: Discovery Shelf Single-Row Scaling, Scrollbar-Free Visual Cues & Cozy Wooden Bookshelf Ambiance

## Objective

Upgrade `DiscoveryShelfWidgetComponent` so all 5 books always stay on a **single horizontal row** across every viewport width (scaling smoothly, never wrapping to line 2), hide the native scrollbar in favor of reactive edge-fade gradients + unobtrusive desktop chevron buttons, and elevate the `feline` shelf into a cozy illustrated-style wooden library showcase (pure CSS + lightweight inline SVGs, zero raster assets, full Light/Dark/AMOLED parity).

---

## Target Files & Line Pointers

- `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.ts` — Add `viewChild<ElementRef<HTMLElement>>('shelfTrack')`, reactive overflow state (`canScrollLeft`, `canScrollRight`), `ResizeObserver` + scroll listener (cleaned up via `DestroyRef`), and `scrollShelf(direction: -1 | 1)` method (honoring `reducedMotion` via `behavior: 'auto' | 'smooth'`).
- `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.html` (`L36-L270`) — Refactor track to single-row `flex flex-nowrap overflow-x-auto no-scrollbar`, add edge-fade overlays + desktop chevron buttons, horizontal cover+metadata book cards seated on the shelf plank, and cozy `feline` SVG vignettes (`aria-hidden="true"`, `pointer-events-none`).
- `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.css` (new or updated) & `src/styles/themes/feline.theme.css` — Add wooden plank tokens (`--shelf-wood-top`, `--shelf-wood-front`, `--shelf-wood-lip`, `--shelf-cavity-bg`) for Light (honey oak), Dark (warm walnut), and AMOLED (subtle dark walnut hairline), plus grounded under-book contact shadows.
- `src/app/core/i18n/domains/dashboard/` (`es` & `en`) — Add aria labels for `scrollLeftAria` / `scrollRightAria` chevron buttons.
- `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.spec.ts` — Update and expand tests for single-row track, `.no-scrollbar`, overflow chevrons, theme-pack shelf variants, and `offlineMode` TBR fallback.

---

## Implementation Requirements

1. **Single-Row Scaling (Zero Second-Line Wrapping):**
   - Replace `md:grid md:grid-cols-4 lg:grid-cols-5` (`L39`) with a single-row flex container:
     `flex flex-nowrap gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth`.
   - Scale each book card smoothly using responsive width (`w-[clamp(210px,26vw,256px)] shrink-0` for horizontal cover+metadata cards, or `flex-[0_0_clamp(...)]`) so all 5 books remain on 1 horizontal line at every viewport width (`320px` through `1920px`) and smoothly shrink as width decreases before engaging horizontal scroll.
2. **Scrollbar-Free Overflow Cues:**
   - Apply `.no-scrollbar` to hide native scrollbars on desktop and mobile.
   - Render subtle left/right edge-fade gradients (`pointer-events-none`, `bg-gradient-to-r from-surface to-transparent`) conditionally when `canScrollLeft()` / `canScrollRight()` is `true`.
   - Render unobtrusive desktop/tablet (`hidden md:inline-flex`) circular chevron scroll buttons (`ChevronLeft` / `ChevronRight`, registered in `lucide-icons.ts`) vertically centered on the left/right edges when overflow exists; keep native touch swipe untouched on mobile.
3. **Cozy Library Ambiance (`feline` Theme — Reference Visual Fidelity, ~5–8 KB SVG, 0 Raster Images, 100% CSP/Offline-Safe):**
   - **Beveled Wooden Plank:** Sunlit top edge, warm wood-grain front face, recessed underside shadow, and grounded contact shadow directly beneath every book cover; adapts via CSS custom properties across Light, Dark, and AMOLED.
   - **Horizontal Cover + Metadata Card:** Each book sits directly on the wood plank with its cover (`aspect-[2/3]`, crisp `book-cover-frame`) on the left and a compact metadata column on the right (category/reason pill, `line-clamp-2` title, author, page count, and compact `+ Guardar` / `Empezar` button aligned to the plank).
   - **Atmospheric Inline SVG Vignettes (`aria-hidden="true"`, `pointer-events-none`, `hidden sm:block` so mobile `320px–412px` stays uncluttered):**
     - Top-right mini floating shelf holding a ceramic mug, pastel mini-books, and a trailing botanical vine cascading softly along the right card border.
     - Subtle recessed lower-shelf cavity beneath the main plank with soft decorative book-spine silhouettes and corner botanicals.
     - 1–2 unobtrusive desktop ledge props (tiny sleeping ginger cat / small stacked book) resting cleanly at the shelf edge without colliding with book cards.
   - **Theme-Pack Parity:** `editorial` renders a refined architectural gallery ledge; `minimal` renders a crisp 1px hairline ledge; all hover/scroll transitions respect `reducedMotion`.
4. **Tests:**
   - Verify single-row `flex-nowrap` + `.no-scrollbar` classes (no wrapping `md:grid-cols-4`).
   - Verify chevron buttons appear/trigger scroll when overflow is simulated and honor `aria-label`.
   - Verify `feline` renders wooden plank + `aria-hidden="true"` cozy vignettes, while `editorial`/`minimal` omit feline ornaments.
   - Verify `offlineMode: true` renders local TBR fallback with zero `fetch()`.

---

## Acceptance Criteria

- All 5 Discovery Shelf books stay on a single horizontal line at every viewport width with zero second-line wrapping and zero visible native scrollbar.
- Desktop users see subtle edge fades + chevron controls when horizontal scroll is available; mobile users swipe smoothly.
- `feline` theme renders the warm beveled wooden bookshelf + cozy SVG ambiance cleanly across Light, Dark, and AMOLED.
- `npm run test:file -- src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.spec.ts` and `npm run verify:fast:quiet` pass.
