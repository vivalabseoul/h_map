// Stable, readable addresses for studios: "lunant-studio-5a3df5d8".
// The short id at the end keeps every slug unique and means a renamed studio keeps its address.

/** Lower-case latin letters and digits separated by single dashes ("Lunant Studio!" -> "lunant-studio"). */
export function slugify(text: string | null | undefined, maxLength = 40): string {
  return (text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // accents: "ü" becomes "u", not "u-"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

/** "<english-name or 'studio'>-<first 8 characters of the id>" */
export function makeWorkshopSlug(names: Partial<Record<'en' | 'ko' | 'ja' | 'zh', string>>, id: string): string {
  const base = slugify(names.en) || 'studio';
  return `${base}-${id.replace(/-/g, '').slice(0, 8)}`;
}
