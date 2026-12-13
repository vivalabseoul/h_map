// ==========================================
// The "all studios" list at the bottom of the home page: every public studio grouped by region, as real links in the
// server-rendered HTML (the map itself is drawn in the browser, so without this a crawler sees an empty home).
// Pure functions: given the studios, build the groups. Covered by tests.
// ==========================================
import type { Locale, Workshop } from '@/types';
import { KOREA_REGIONS, getKoreaRegion } from './koreaRegions';
import { CRAFT_LABEL, craftKeyOf } from './landing';
import { plainText } from './text';

export interface DirectoryStudio {
  name: string;
  craft: string;
  href: string;
}

export interface DirectoryGroup {
  /** region key ("서울") or "other" for studios outside the Korean regions */
  key: string;
  label: string;
  studios: DirectoryStudio[];
}

/** Which languages to try for a studio name: the page language, then English, then Korean (a Korean page: Korean, then English). */
export function nameOrder(locale: Locale): Locale[] {
  return locale === 'ko' ? ['ko', 'en'] : [locale, 'en', 'ko'];
}

export function studioName(workshop: Pick<Workshop, 'name'>, locale: Locale): string {
  for (const l of nameOrder(locale)) {
    const name = plainText(workshop.name?.[l]);
    if (name) return name;
  }
  return '';
}

const OTHER_LABEL: Record<Locale, string> = { ko: '기타 지역', en: 'Other regions', ja: 'その他の地域', zh: '其他地区' };

/** Public (active, not private) studios only. Studios without any name are left out. */
export function buildDirectory(workshops: Workshop[], locale: Locale): { total: number; groups: DirectoryGroup[] } {
  const byRegion = new Map<string, DirectoryStudio[]>();
  let total = 0;

  for (const w of workshops) {
    if (w.status !== 'active' || w.isPrivate) continue;
    const name = studioName(w, locale);
    if (!name) continue;
    const slug = w.slug || w.id;
    if (!slug) continue;

    const craftKey = craftKeyOf(w.category);
    const craft = CRAFT_LABEL[craftKey]?.[locale] || CRAFT_LABEL[craftKey]?.en || plainText(w.category);
    const key = getKoreaRegion(w.address)?.key ?? 'other';
    const list = byRegion.get(key) ?? [];
    list.push({ name, craft, href: `/${locale}/workshops/${encodeURIComponent(slug)}` });
    byRegion.set(key, list);
    total += 1;
  }

  const sortStudios = (list: DirectoryStudio[]) => list.sort((a, b) => a.name.localeCompare(b.name, locale));
  const groups: DirectoryGroup[] = [];
  for (const region of KOREA_REGIONS) {
    const list = byRegion.get(region.key);
    if (list) groups.push({ key: region.key, label: region.label[locale] || region.label.ko, studios: sortStudios(list) });
  }
  const other = byRegion.get('other');
  if (other) groups.push({ key: 'other', label: OTHER_LABEL[locale], studios: sortStudios(other) });

  return { total, groups };
}
