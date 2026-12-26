# Task 34C.2: Converter Modal Bottom-Sheet Animation & Expanded Pure-TS Writers

> **Phase:** 34C (`v3.6.0` — no version bump)
> **Recommended Model:** Gemini Helium (High)

---

## Goal

Add a smooth, GPU-composited slide-up-from-bottom + backdrop-blur animation to `<app-ebook-converter-modal>` (lazy component CSS, reduced-motion safe) and expand the pure-TS local format converter engine & Web Worker to generate `.fb2`, `.rtf`, and DRM-free uncompressed `.mobi` (PalmDOC/MOBI 6) outputs.

---

## Target Files & Line Pointers

- `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.html` (lines 1–297)
- `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.ts` (lines 1–327)
- `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.css` (new lazy component stylesheet)
- `src/app/features/settings/models/ebook-converter.model.ts` (lines 1–186)
- `src/app/features/settings/utils/converter-writers.utils.ts` (lines 1–393)
- `src/app/features/settings/utils/converter-mobi-writer.utils.ts` (new pure-TS uncompressed PalmDOC/MOBI 6 writer, `< 300` lines)
- `src/app/features/settings/utils/converter-fb2-rtf-writers.utils.ts` (new pure-TS FB2 2.0 XML & RTF writers, `< 300` lines)
- `src/app/features/settings/services/ebook-converter.service.ts`
- `src/app/features/settings/workers/ebook-converter.worker.ts`
- `src/app/features/settings/components/ebook-converter-panel/ebook-converter-panel.html`
- `src/app/features/settings/utils/ebook-converter.i18n.ts` & `ebook-converter.en.i18n.ts`

---

## Requirements

### 1. Converter Modal Bottom-Sheet Entrance & Exit Animation

- Add a dedicated component stylesheet `ebook-converter-modal.css` (kept lazy with the `@defer` modal so **0 bytes** are added to the initial bundle).
- **Mobile & Desktop (Bottom-Anchored Sheet Trial):** Anchor the modal to the bottom center of the viewport on **both** mobile and desktop (`items-end justify-center`, `p-0`, `rounded-t-2xl`, keeping `w-full max-w-lg` or `sm:max-w-xl` on desktop with `sm:rounded-t-2xl sm:rounded-b-none sm:border-b-0`). Animate the panel sliding smoothly from the bottom (`translate3d(0, 100%, 0)` → `translate3d(0, 0, 0)`) in `240ms cubic-bezier(0.16, 1, 0.3, 1)` while the backdrop fades in (`opacity: 0 → 1`) with `backdrop-blur-xs`.
- **Closing state (`isClosing` signal):** Play a lightweight `180ms` reverse slide-down + backdrop fade-out before emitting `closed` (instant close with zero delay when `reducedMotion` is active).
- **Reduced Motion:** Disable all animations under `:host-context([data-reduced-motion='reduce'])` and `@media (prefers-reduced-motion: reduce)`.
- Use only GPU-composited properties (`transform`, `opacity`).

### 2. Expanded Pure-TS Output Writers (Zero External Dependencies)

- Expand `ConvertibleTargetFormat` to: `'epub' | 'fb2' | 'mobi' | 'html' | 'md' | 'txt' | 'rtf' | 'pdf'`.
- Update `CONVERSION_MATRIX` & `TARGET_FORMAT_MIME_TYPES`:
  - All reflowable source formats (`txt`, `md`, `html`, `fb2`, `epub`, `mobi`, `azw3`, `kf8`, `azw`) can convert to any other supported target format (never offering identical source→target, e.g. `fb2` omits `fb2`, `mobi` omits `mobi`, `epub` omits `epub`).
  - `cbz` remains `['pdf']`; `pdf` remains `[]` (lossy fixed-layout PDF → reflowable remains excluded in web).
- **`.fb2` Writer (`writeFb2Document` in `converter-fb2-rtf-writers.utils.ts`):**
  - Valid UTF-8 FictionBook 2.0 XML (`<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">`).
  - Includes `<description><title-info>` (title, author, lang, annotation, `<coverpage><image l:href="#cover.img"/>`), `<body>` with structured `<section><title><p>...</p></title>` paragraphs, and `<binary id="cover.img" content-type="...">base64</binary>` when a cover is present.
- **`.rtf` Writer (`writeRtfDocument` in `converter-fb2-rtf-writers.utils.ts`):**
  - Clean RTF 1.9 document with UTF-8 Unicode escape encoding (`\uN?`) for Spanish/accented characters, title/author header, bold section headings, and clean paragraph spacing (`\par`).
- **`.mobi` Writer (`writeMobiDocument` in `converter-mobi-writer.utils.ts`):**
  - Pure-TS, DRM-free, uncompressed PalmDOC / MOBI 6 binary (`application/x-mobipocket-ebook`):
    - Valid 78-byte PalmDB header (`BOOKMOBI` type/creator) + Record Info List.
    - Record 0: 16-byte PalmDOC header (compression = `1` uncompressed, text length, record count, record size `4096`) + MOBI header (`MOBI` magic, encoding = `65001` UTF-8, version `6`, full title offset/length) + EXTH header (`EXTH` magic with Author `100` & Updated Title `503` records).
    - Text records split cleanly into `<= 4096`-byte UTF-8 chunks with clean HTML markup (`<html><body><h1>...</h1><p>...</p><mbp:pagebreak/>...</body></html>`) + trailing FLIS/FCIS/EOF records for wide compatibility (Kindle, Calibre, Pawlum `foliate-js`).
- Wire all 3 writers into `ebook-converter.worker.ts` and main-thread fallback in `ebook-converter.service.ts`.
- Ensure `replaceLinkedEbook()` in `ebook-converter-modal.ts` handles `.fb2` and `.mobi` (supported `EbookFormat`s) seamlessly while disabling/hiding "Replace linked eBook" cleanly when the target format is `.rtf` (download-only, not a Pawlum reader format) with clear bilingual `es`/`en` copy.

---

## Verification

- Unit tests for `writeFb2Document`, `writeRtfDocument`, `writeMobiDocument` (verifying XML structure, UTF-8 accented characters, `BOOKMOBI` / `MOBI` / `EXTH` binary headers, round-trip `CONVERSION_MATRIX`, and modal closing/download-only `.rtf` handling).
- Run `npm run test:file` on converter specs and `npm run verify:quiet` (confirm initial bundle `<= 985 kB`).
- Update Task 34C.2 checkbox in `index.md` and commit semantically.
