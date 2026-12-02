const DISALLOWED_PATHS = new Set(['/', '/login', '/register']);

export function sanitizeRedirectPath(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\') || /[\x00-\x1f\x7f]/.test(trimmed)) return null;
  const pathname = trimmed.split(/[?#]/, 1)[0];
  if (DISALLOWED_PATHS.has(pathname)) return null;
  return trimmed;
}

export function buildRedirectTarget(
  pathname: string,
  params: Record<string, string | string[] | undefined>,
): string | null {
  if (!pathname || pathname === '/' || pathname === '/map') return null;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry !== undefined) search.append(key, entry);
      }
    } else {
      search.append(key, value);
    }
  }
  const query = search.toString();
  return sanitizeRedirectPath(query ? `${pathname}?${query}` : pathname);
}
