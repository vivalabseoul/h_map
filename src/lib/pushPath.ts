// Browser-safe: where tapping a push leads. Only a path inside the site is ever used.
const CONTROL_CHARS = /[\u0000-\u001f]/;

export function safePushPath(link: string | null | undefined): string {
  const raw = (link || '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || CONTROL_CHARS.test(raw)) return '/';
  return raw.slice(0, 300);
}

const LOCALES = ['ko', 'en', 'ja', 'zh'];

/** "/my/bookings" -> "/ko/my/bookings"; a path that already starts with a language is kept. */
export function localizePath(path: string, locale: string): string {
  const safe = safePushPath(path);
  const first = safe.split('/')[1];
  if (LOCALES.includes(first)) return safe;
  return `/${locale}${safe === '/' ? '' : safe}`;
}
