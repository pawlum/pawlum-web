const PRIMARY_HEADER_ROUTES = new Set(['/', '/books', '/series', '/explore', '/stats']);

export function isPrimaryHeaderRoute(url: string): boolean {
  const cleanPath = (url.split(/[?#]/, 1)[0] || '/').replace(/\/+$/, '') || '/';
  return PRIMARY_HEADER_ROUTES.has(cleanPath);
}

/**
 * Returns true for full-screen distraction-free routes (`/reader/:id`, `/listen/:id`)
 * where global navigation chrome and shortcuts are hidden.
 */
export function isImmersiveRoute(url: string): boolean {
  return (
    url === '/reader' ||
    url.startsWith('/reader/') ||
    url === '/listen' ||
    url.startsWith('/listen/')
  );
}
