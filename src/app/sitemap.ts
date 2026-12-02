import { MetadataRoute } from 'next';
import { getWorkshops, getFleaMarkets } from '@/lib/database';
import { isEventVisible } from '@/lib/eventStatus';

function safeDate(val: any): string {
  if (!val) return new Date().toISOString();
  const d = new Date(val);
  if (isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

const BASE_URL = 'https://www.artflowmap.com';
const LOCALES = ['ko', 'en', 'ja', 'zh'] as const;

/** The four language versions of a path, so each sitemap entry also tells search engines about its translations. */
function languageAlternates(path: string): { languages: Record<string, string> } {
  return {
    languages: {
      ...Object.fromEntries(LOCALES.map((loc) => [loc, `${BASE_URL}/${loc}${path}`])),
      'x-default': `${BASE_URL}/en${path}`,
    },
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = BASE_URL;
  const locales = LOCALES;

  // 1. Static Routes
  const staticRoutes = [
    '',
    '/about',
    '/notices',
    '/faq',
    '/contact',
    '/privacy',
    '/terms',
  ];

  const staticUrls: MetadataRoute.Sitemap = [];

  staticRoutes.forEach((route) => {
    locales.forEach((loc) => {
      const priority = route === '' ? 1.0 : 0.8;
      const changeFrequency: 'daily' | 'weekly' = route === '' ? 'daily' : 'weekly';

      staticUrls.push({
        url: `${baseUrl}/${loc}${route}`,
        lastModified: new Date().toISOString(),
        changeFrequency,
        priority,
        alternates: languageAlternates(route),
      });
    });
  });

  // 2. Dynamic Workshop Routes
  const workshops = await getWorkshops();
  const workshopUrls: MetadataRoute.Sitemap = [];

  workshops.forEach((w) => {
    const slug = w.slug || w.id;
    const lastModified = safeDate(w.createdAt);

    locales.forEach((loc) => {
      workshopUrls.push({
        url: `${baseUrl}/${loc}/workshops/${slug}`,
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.9,
        alternates: languageAlternates(`/workshops/${slug}`),
      });
    });
  });

  // 3. Dynamic Flea Market / Festival Routes
  const fleaMarkets = await getFleaMarkets();
  const festivalUrls: MetadataRoute.Sitemap = [];

  fleaMarkets.filter((m) => isEventVisible(m)).forEach((m) => {
    const lastModified = safeDate(m.date);

    locales.forEach((loc) => {
      festivalUrls.push({
        url: `${baseUrl}/${loc}/fleamarkets/${m.id}`,
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.85,
        alternates: languageAlternates(`/fleamarkets/${m.id}`),
      });
    });
  });

  // 4. Programmatic SEO Routes (pSEO)
  const pseoCityCrafts = [
    { city: 'seoul', craft: 'pottery' },
    { city: 'seoul', craft: 'leather' },
    { city: 'seoul', craft: 'perfume' },
    { city: 'seoul', craft: 'candle' },
    { city: 'busan', craft: 'pottery' },
    { city: 'busan', craft: 'leather' },
    { city: 'jeju', craft: 'candle' },
  ];

  const pseoUrls: MetadataRoute.Sitemap = [];

  pseoCityCrafts.forEach(({ city, craft }) => {
    locales.forEach((loc) => {
      pseoUrls.push({
        url: `${baseUrl}/${loc}/explore/${city}/${craft}`,
        lastModified: new Date().toISOString(),
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    });
  });

  // 5. Korean Curation Course Routes
  const courseSlugs = [
    'seoul-pottery-festival',
    'busan-craft-tour',
    'jeju-candle-market',
  ];

  const courseUrls: MetadataRoute.Sitemap = [];

  courseSlugs.forEach((slug) => {
    locales.forEach((loc) => {
      courseUrls.push({
        url: `${baseUrl}/${loc}/courses/${slug}`,
        lastModified: new Date().toISOString(),
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    });
  });

  return [
    ...staticUrls,
    ...workshopUrls,
    ...festivalUrls,
    ...pseoUrls,
    ...courseUrls,
  ];
}
