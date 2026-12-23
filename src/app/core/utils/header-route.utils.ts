const PRIMARY_HEADER_ROUTES = new Set(['/', '/books', '/series', '/explore', '/stats']);

export function isPrimaryHeaderRoute(url: string): boolean {
  const cleanPath = (url.split(/[?#]/, 1)[0] || '/').replace(/\/+$/, '') || '/';
  return PRIMARY_HEADER_ROUTES.has(cleanPath);
}
