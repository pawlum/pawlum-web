import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Idempotently patches `foliate-js` iframe sandbox attributes so Chromium/Firefox
 * receive `sandbox="allow-same-origin"` (eliminating the `allow-scripts` +
 * `allow-same-origin` sandbox escape warning), while preserving `allow-scripts`
 * strictly on Safari/WebKit where WebKit bug #218086 requires it (still guarded
 * by our injected `<meta http-equiv="Content-Security-Policy" content="... script-src 'none' ...">`).
 */
const TARGETS = [
  {
    path: resolve('node_modules/foliate-js/paginator.js'),
    search: "this.#iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts')",
    replace:
      "this.#iframe.setAttribute('sandbox', /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ? 'allow-same-origin allow-scripts' : 'allow-same-origin')",
  },
  {
    path: resolve('node_modules/foliate-js/fixed-layout.js'),
    search: "iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts')",
    replace:
      "iframe.setAttribute('sandbox', /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ? 'allow-same-origin allow-scripts' : 'allow-same-origin')",
  },
];

// Foliate's pagination writes layout from its observer callbacks. Schedule those
// writes outside observer delivery and cancel pending work when the view closes.
const paginatorPath = resolve('node_modules/foliate-js/paginator.js');
for (const method of ['expand', 'render']) {
  TARGETS.push({
    path: paginatorPath,
    search: `#observer = new ResizeObserver(() => this.${method}())`,
    replace: `#resizeFrame = null
    #observer = new ResizeObserver(() => {
        if (this.#resizeFrame !== null) return
        this.#resizeFrame = requestAnimationFrame(() => {
            this.#resizeFrame = null
            this.${method}()
        })
    })`,
  });
}
for (const search of [
  'if (this.document) this.#observer.unobserve(this.document.body)',
  'this.#observer.unobserve(this)',
]) {
  TARGETS.push({
    path: paginatorPath,
    search,
    replace: `this.#observer.disconnect()
        if (this.#resizeFrame !== null) cancelAnimationFrame(this.#resizeFrame)`,
  });
}

// Preserve the relocation reason without changing the saved location object.
TARGETS.push({
  path: resolve('node_modules/foliate-js/view.js'),
  search: "this.#emit('relocate', this.lastLocation)",
  replace: "this.#emit('relocate', { ...this.lastLocation, reason })",
});

let patchedCount = 0;

for (const target of TARGETS) {
  if (!existsSync(target.path)) {
    continue;
  }

  const original = readFileSync(target.path, 'utf8');
  if (original.includes(target.search)) {
    const updated = original.replace(target.search, target.replace);
    writeFileSync(target.path, updated, 'utf8');
    patchedCount++;
  }
}

console.log(`[patch-foliate-sandbox] Done (patched ${patchedCount} replacement(s)).`);
