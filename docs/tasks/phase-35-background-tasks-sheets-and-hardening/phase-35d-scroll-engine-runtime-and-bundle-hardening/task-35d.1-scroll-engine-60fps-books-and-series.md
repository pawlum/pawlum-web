# Task 35D.1 — 60 FPS Scroll Engine (`/books` Grid/Detailed/Compact & `/series`)

## Objective

Eliminate all main-thread layout thrashing, style recalculation storms, and dropped frames when scrolling both **down** and **up** on `/books` and `/series`, achieving locked ~60 FPS (`<= 17.5 ms` avg under 4× CPU throttling) **without removing or degrading any hover animation, ambient animation, or visual effect**.

---

## Root Causes Proven by Chromium CDP A/B Isolation

1. **Scroll-by `:hover` storm (`58 layouts / 92.9 ms`, `200 style recalcs / 244.9 ms`):** Passing the pointer over cards during mouse-wheel scroll triggers continuous `:hover` enter/leave transitions (`transform`, `border-color`, `background-color` via `color-mix()`, and `group-hover:scale-105`) on 4–8 cards simultaneously.
2. **Ambient infinite CSS animations during scroll:** `.streak-flame-animated` (inside sticky `backdrop-blur-md` `<app-top-header>`) and 4 infinite keyframes in `reading-familiar.css` trigger continuous compositor/style work every frame while scrolling.
3. **Missing `paint` containment + per-card nested `@container`:** `.catalog-card-contain` lacks `paint` containment, and every `BookGridCard` / `BookDetailedCard` instantiates its own `@container` on `grid-card-quick-actions` / `detailed-card-quick-actions` (100–300 container query contexts).
4. **`CoverColorService` draining mid-scroll (`127.8 ms` JS spike while scrolling up):** `requestIdleCallback({ timeout: 500 })` forces 16×16 canvas `drawImage` + `getImageData` + `localStorage.setItem` + signal mutations during active scrolling.
5. **Layout thrashing in Compact & Saga lists (`153 layouts down / 106 up`):** `.catalog-row-contain` and `.saga-card-contain` use `content-visibility: auto` with mismatched intrinsic heights.
6. **Large synchronous batch mounts (`max = 200 ms`):** `VISIBLE_BOOKS_STEP = 36` with `rootMargin: '400px 0px'` mounts ~2,500 DOM nodes in a single frame when nearing the bottom; `/series` mounts `16,456` DOM nodes for 24 sagas.

---

## Target Files & Line Pointers

- **New:** `src/app/core/services/scroll-activity.service.ts` + `.spec.ts`
- **Edit:** `src/app/core/services/cover-color.service.ts` (`L50-L120`, `L170-L195`, `L230-L275`)
- **Edit:** `src/app/features/books/pages/books-page/books-page.ts` (`L60-L62`, `L165-L180`) & `books-page.html` (`L85-L158`)
- **Edit:** `src/app/features/books/utils/books-shelf-filter.utils.ts` (`L125-L148`)
- **Edit:** `src/app/features/books/components/cards/book-grid-card/book-grid-card.html` (`L175-L245`)
- **Edit:** `src/app/features/books/components/cards/book-detailed-card/book-detailed-card.html` (`L175-L240`)
- **Edit:** `src/app/features/series/pages/series-page/series-page.ts` (`L35-L37`, `L95-L125`) & `series-page.html` (`L95-L130`)
- **Edit:** `src/app/shared/components/streak-flame-icon/streak-flame-icon.css` (`L1-L30`)
- **Edit:** `src/app/shared/components/reading-familiar/reading-familiar.css` (`L1-L40`)
- **Edit:** `src/styles.css` (`L300-L360` — or `src/styles/cards.css` after `35D.3`)

---

## Implementation Plan

### 1. Create `ScrollActivityService` (`src/app/core/services/scroll-activity.service.ts`)

- `@Injectable({ providedIn: 'root' })`, injecting `DOCUMENT`, `PLATFORM_ID`, and `DestroyRef`.
- Expose `readonly isScrolling = signal<boolean>(false)` (read-only signal).
- Attach a single `{ passive: true }` `window` `'scroll'` listener + `{ passive: true }` `'pointerdown'` listener (cleaned up via `DestroyRef.onDestroy()`).
- **Smart activation without hurting clicks or micro-nudges:**
  - Track `lastScrollY`. Only enter scrolling state (`isScrolling.set(true)` and `document.documentElement.classList.add('pawlum-scrolling')`) when scroll displacement within a 150 ms window exceeds `12px` (or 2 consecutive scroll events fire).
  - Reset an idle timer (`SCROLL_IDLE_MS = 110`) on every scroll event; when it expires, remove `'pawlum-scrolling'` and set `isScrolling.set(false)`.
  - On `'pointerdown'`, **immediately** clear `'pawlum-scrolling'` and set `isScrolling.set(false)` so clicking a card right as scrolling decelerates NEVER misses a tap/click.
  - Guard SSR (`!isPlatformBrowser`) safely.

### 2. Zero-Loss Scroll-Active CSS Rules

- Add a `.catalog-scroll-surface` class to the catalog `<section>` containers in `books-page.html` (Grid, Detailed, Compact) and `series-page.html` (Sagas gallery).
- In global CSS (`src/styles.css` / `cards.css`):
  ```css
  html.pawlum-scrolling .catalog-scroll-surface {
    pointer-events: none;
  }
  ```
  - Because `pointer-events: none` is applied only to the card grid while scrolling, native `window` wheel/touch/scrollbar scrolling continues at 100% speed, while zero `:hover` enter/leave transitions fire across passing cards. The millisecond scrolling stops (or on `pointerdown`), all hover lifts (`hover:-translate-y-1`), cover zooms (`group-hover:scale-105`), and adaptive tint glows work identically.
- Pause ambient infinite keyframes strictly during scroll frames (they resume seamlessly from their exact phase when scrolling stops):
  - In `streak-flame-icon.css`:
    ```css
    :host-context(html.pawlum-scrolling) .streak-flame-animated {
      animation-play-state: paused;
    }
    ```
  - In `reading-familiar.css`:
    ```css
    :host-context(html.pawlum-scrolling) .familiar-body,
    :host-context(html.pawlum-scrolling) .familiar-head,
    :host-context(html.pawlum-scrolling) .familiar-ear-right,
    :host-context(html.pawlum-scrolling) .familiar-yarn,
    :host-context(html.pawlum-scrolling) .familiar-sleep-z {
      animation-play-state: paused;
    }
    ```

### 3. Containment & Eliminating Per-Card `@container` Overhead

- Update containment classes in `src/styles.css`:
  - `.catalog-card-contain`: change `contain: layout style;` → `contain: layout style paint;` (existing `padding: 6px 4px 10px; margin: -6px -4px -10px;` prevents hover shadow/lift clipping!).
  - `.catalog-row-contain`: change `contain: layout style paint; content-visibility: auto; contain-intrinsic-size: auto 64px;` → `contain: layout style paint;` (progressive windowing already bounds mounted DOM rows, eliminating all 153/106 scroll layout passes!).
  - `.saga-card-contain`: remove `content-visibility: auto; contain-intrinsic-size: auto 240px;`, keeping `contain: layout style paint; padding: 6px 4px 10px; margin: -6px -4px -10px;`.
- Remove nested `@container` from `book-grid-card.html` (`L179`, `data-testid="grid-card-quick-actions"`) and `book-detailed-card.html` (`L177`, `data-testid="detailed-card-quick-actions"`):
  - Replace `@[140px]:*`, `@[165px]:*`, `@[205px]:inline` inside `grid-card-quick-actions` with standard responsive `sm:` / `xl:` utilities (or parent grid container rules) that preserve exact visual density across `320px–1920px` with zero horizontal overflow and zero per-card container query contexts.
  - Keep `min-w-0` and `shrink-0` symmetry intact down to `320px`.

### 4. Pause `CoverColorService` Extraction During Scroll & Fix Duplicate Cleanup

- Inject `ScrollActivityService` in `CoverColorService`.
- Inside `drainQueue()`, if `this.scrollActivity.isScrolling()` is `true`, defer draining until scrolling stops (subscribe via a lightweight `effect()` or re-schedule when `isScrolling()` flips `true` → `false`) instead of forcing `drawImage` / `getImageData` / `localStorage.setItem` mid-scroll!
- Change `requestIdleCallback(..., { timeout: 500 })` → `{ timeout: 1500 }` so idle extraction yields cleanly to user interactions.
- Remove the duplicate `if (this.persistTimer !== null)` cleanup block in `clearCache()` (`L174-L185`).

### 5. Tune Progressive Windowing Batch Size & Sentinel Pre-Fetch

- In `books-page.ts`: keep `INITIAL_VISIBLE_BOOKS = 36`, lower `VISIBLE_BOOKS_STEP = 24` (reduces single-tick DOM mount spike by 33%).
- In `books-shelf-filter.utils.ts` (`L143`): increase `IntersectionObserver` `rootMargin` from `'400px 0px'` → `'800px 0px'` so next batch pre-mounts well before the user reaches the bottom.
- In `series-page.ts`: reduce `INITIAL_VISIBLE_SAGAS = 16`, `VISIBLE_SAGAS_STEP = 16`, and increase sentinel `rootMargin` to `'700px 0px'` (cuts initial `/series` DOM nodes by ~33%).

---

## Verification

- Unit specs:
  - `src/app/core/services/scroll-activity.service.spec.ts` (activation threshold, 110ms idle release, immediate `pointerdown` release, `DestroyRef` cleanup).
  - Update `cover-color.service.spec.ts` (asserts extraction defers while `ScrollActivityService.isScrolling()` is `true` and resumes when `false`).
  - Update `books-page.spec.ts` & `series-page.spec.ts` if any test asserts `VISIBLE_BOOKS_STEP === 36` or `INITIAL_VISIBLE_SAGAS === 24`.
- Run `npm run verify:quiet` and confirm with CDP scroll benchmark on `/books` that Grid/Compact scroll stays `<= 18 ms` avg with `<= 2` layouts on mounted scroll!
