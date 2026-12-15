// Where to bring a visitor back after they sign in (for example to the class they wanted to book).
// Kept in localStorage so it also works when the sign-in finishes in a new tab (email confirmation link).

const KEY = 'afm_return_to';
export const RETURN_PATH_TTL_MS = 60 * 60 * 1000;

/** Only paths inside this site: "/ko/..." yes; "//evil.com", "/\evil.com", "https://…", "javascript:…" no. */
export function isInternalPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 500) return false;
  // browsers treat "\" like "/" and drop tabs/newlines, so both can turn a path into another host
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return false;
  return path.startsWith('/') && !path.startsWith('//');
}

export function saveReturnPath(path: string): void {
  if (!isInternalPath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // storage blocked (private mode): the visitor just lands on the home page
  }
}

/** Returns the saved path once: it is removed whether or not it is still usable. */
export function takeReturnPath(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof at !== 'number' || Date.now() - at > RETURN_PATH_TTL_MS) return null;
    return isInternalPath(path) ? path : null;
  } catch {
    return null;
  }
}
