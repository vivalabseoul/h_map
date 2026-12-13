// Server component: the list of every public studio, folded under the map. Real links in the first HTML response,
// so search engines and AI crawlers can follow them; people open it with one click.
import { unstable_cache } from 'next/cache';
import { getWorkshops } from '@/lib/database';
import { buildDirectory } from '@/lib/homeDirectory';
import type { Locale, Workshop } from '@/types';
import styles from './HomeDirectory.module.css';

const SUMMARY: Record<Locale, (n: number) => string> = {
  ko: (n) => `모든 공방 보기 (${n})`,
  en: (n) => `Browse all studios (${n})`,
  ja: (n) => `すべての工房を見る（${n}）`,
  zh: (n) => `查看所有工作室（${n}）`,
};

// Only what the list needs, fetched at most once an hour (the studio list changes slowly)
const getDirectoryStudios = unstable_cache(
  async (): Promise<Pick<Workshop, 'id' | 'slug' | 'name' | 'category' | 'address' | 'status' | 'isPrivate'>[]> => {
    const all = await getWorkshops();
    return all
      .filter((w) => w.status === 'active' && !w.isPrivate)
      .map((w) => ({ id: w.id, slug: w.slug, name: w.name, category: w.category, address: w.address, status: w.status, isPrivate: w.isPrivate }));
  },
  ['home-directory-studios'],
  { revalidate: 3600 },
);

export default async function HomeDirectory({ locale }: { locale: Locale }) {
  let studios: Awaited<ReturnType<typeof getDirectoryStudios>> = [];
  try {
    studios = await getDirectoryStudios();
  } catch {
    return null;
  }
  const { total, groups } = buildDirectory(studios as Workshop[], locale);
  if (total === 0) return null;

  return (
    <details className={styles.box}>
      <summary className={styles.summary}>{SUMMARY[locale](total)}</summary>
      <nav className={styles.nav} aria-label={SUMMARY[locale](total)}>
        {groups.map((group) => (
          <section key={group.key} className={styles.group}>
            <h2>
              {group.label} ({group.studios.length})
            </h2>
            <ul className={styles.list}>
              {group.studios.map((s) => (
                <li key={s.href}>
                  <a href={s.href}>{s.name}</a>
                  {s.craft && <span> · {s.craft}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </details>
  );
}
