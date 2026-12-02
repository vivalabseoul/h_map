import { describe, expect, it } from 'vitest';
import {
  ALL_CRAFTS,
  CITY_SLUGS,
  CRAFT_KEYS,
  CRAFT_LABEL,
  craftKeyOf,
  craftLabel,
  landingCombos,
  landingDescription,
  landingEvents,
  landingHeading,
  landingIntro,
  landingPathFor,
  landingTitle,
  landingWorkshops,
  parseLanding,
  regionLabel,
  relatedLandings,
} from '../landing';
import { KOREA_REGIONS } from '../koreaRegions';
import type { FleaMarket, Workshop } from '@/types';

const LOCALES = ['ko', 'en', 'ja', 'zh'] as const;
const TODAY = '2026-12-01';

const studio = (id: string, address: string, category: string, extra: Partial<Workshop> = {}): Workshop =>
  ({
    id,
    slug: id,
    name: { ko: id, en: id, ja: id, zh: id },
    category,
    description: { ko: '', en: '', ja: '', zh: '' },
    address: { ko: address, en: '', ja: '', zh: '' },
    lat: 0,
    lng: 0,
    images: [],
    rating: 0,
    reviewCount: 0,
    tags: [],
    languages: [],
    region: 'korea',
    status: 'active',
    isPrivate: false,
    createdAt: '2026-11-01T00:00:00Z',
    ...extra,
  }) as unknown as Workshop;

const event = (id: string, address: string, date: string, extra: Partial<FleaMarket> = {}): FleaMarket =>
  ({
    id,
    name: { ko: id, en: id, ja: id, zh: id },
    date,
    address: { ko: address, en: '', ja: '', zh: '' },
    lat: 0,
    lng: 0,
    images: [],
    description: { ko: '', en: '', ja: '', zh: '' },
    status: 'active',
    ...extra,
  }) as unknown as FleaMarket;

describe('the known words', () => {
  it('maps every city word to a real region and keeps the three old addresses', () => {
    const regionKeys = new Set(KOREA_REGIONS.map((r) => r.key));
    for (const [slug, key] of Object.entries(CITY_SLUGS)) expect(regionKeys.has(key), slug).toBe(true);
    expect(CITY_SLUGS.seoul).toBe('서울');
    expect(CITY_SLUGS.busan).toBe('부산');
    expect(CITY_SLUGS.jeju).toBe('제주');
    expect(Object.keys(CITY_SLUGS).length).toBe(KOREA_REGIONS.length);
  });

  it('has a label and a description of the class in every language for every craft', () => {
    for (const craft of CRAFT_KEYS) {
      for (const locale of LOCALES) {
        expect(CRAFT_LABEL[craft]?.[locale], `${craft} ${locale}`).toBeTruthy();
        expect(landingDescription('X', craft, craftLabel(craft, locale), 1, locale).length, `${craft} ${locale}`).toBeGreaterThan(40);
      }
    }
  });

  it('knows the crafts the data really has, not only the eight classic ones', () => {
    for (const craft of ['pottery', 'resin-art', 'glass', 'soap', 'flower', 'wood-working', 'calligraphy', 'visual-art', 'toy-crafts', 'k-craft']) {
      expect(CRAFT_KEYS, craft).toContain(craft);
    }
    expect(CRAFT_KEYS).not.toContain(ALL_CRAFTS);
  });

  it('turns hand-typed category names into one key', () => {
    expect(craftKeyOf('GLASS')).toBe('glass');
    expect(craftKeyOf('WOOD WORKING')).toBe('wood-working');
    expect(craftKeyOf('Resin Art')).toBe('resin-art');
    expect(craftKeyOf('K-Craft')).toBe('k-craft');
    expect(craftKeyOf('')).toBe('');
    expect(craftKeyOf(null)).toBe('');
  });
});

describe('parseLanding', () => {
  it('understands a known region and craft', () => {
    const landing = parseLanding('seoul', 'pottery');
    expect(landing?.region.key).toBe('서울');
    expect(landing?.craft).toBe('pottery');
    expect(parseLanding('Busan', 'LEATHER')?.region.key).toBe('부산');
  });

  it('understands the page of a whole region', () => {
    expect(parseLanding('seoul', 'all')?.craft).toBe(ALL_CRAFTS);
    expect(parseLanding('mars', 'all')).toBeNull();
  });

  it('refuses anything else, so made-up addresses are a 404 and not an empty page', () => {
    expect(parseLanding('mars', 'pottery')).toBeNull();
    expect(parseLanding('seoul', 'unknown')).toBeNull();
    expect(parseLanding('seoul', 'everything')).toBeNull();
    expect(parseLanding('', '')).toBeNull();
  });
});

describe('landingWorkshops', () => {
  const workshops = [
    studio('seoul-pot-1', '서울 마포구 어딘가 1', 'pottery'),
    studio('seoul-pot-2', '서울특별시 성동구 2', 'pottery', { images: ['https://img/a.jpg'] }),
    studio('seoul-leather', '서울 마포구 3', 'leather'),
    studio('busan-pot', '부산 해운대구 4', 'pottery'),
    studio('seoul-pot-private', '서울 마포구 5', 'pottery', { isPrivate: true }),
    studio('seoul-pot-pending', '서울 마포구 6', 'pottery', { status: 'pending' }),
    studio('nowhere', '주소 없음', 'pottery'),
  ];

  it('takes the studios of that region AND craft only (a Busan studio is not a Seoul one)', () => {
    const ids = landingWorkshops(workshops, '서울', 'pottery').map((w) => w.id);
    expect(ids).toContain('seoul-pot-1');
    expect(ids).toContain('seoul-pot-2');
    expect(ids).not.toContain('seoul-leather');
    expect(ids).not.toContain('busan-pot');
    expect(ids).not.toContain('nowhere');
  });

  it('leaves out private and unapproved studios', () => {
    const ids = landingWorkshops(workshops, '서울', 'pottery').map((w) => w.id);
    expect(ids).not.toContain('seoul-pot-private');
    expect(ids).not.toContain('seoul-pot-pending');
  });

  it('puts studios with a picture first, then the ones with more reviews', () => {
    const list = [
      studio('plain', '서울 a', 'pottery', { reviewCount: 9 }),
      studio('pic', '서울 b', 'pottery', { images: ['https://img/x.jpg'], reviewCount: 0 }),
      studio('few', '서울 c', 'pottery', { images: ['https://img/y.jpg'], reviewCount: 1 }),
    ];
    expect(landingWorkshops(list, '서울', 'pottery').map((w) => w.id)).toEqual(['few', 'pic', 'plain']);
  });
});

describe('landingEvents', () => {
  const events = [
    event('seoul-year', '서울 종로구 1', '상시'),
    event('seoul-soon', '서울 종로구 2', '2026-12-05 ~ 2026-12-07'),
    event('seoul-over', '서울 종로구 3', '2026-11-01'),
    event('busan-soon', '부산 중구 4', '2026-12-05'),
    event('seoul-off', '서울 종로구 5', '2026-12-05', { status: 'inactive' }),
  ];

  it('keeps festivals of the same region that are not over, limited-time ones first', () => {
    expect(landingEvents(events, '서울', 6, TODAY).map((e) => e.id)).toEqual(['seoul-soon', 'seoul-year']);
  });

  it('respects the limit', () => {
    expect(landingEvents(events, '서울', 1, TODAY)).toHaveLength(1);
  });
});

describe('landingCombos and the sitemap', () => {
  const workshops = [
    studio('a', '서울 마포구 1', 'pottery'),
    studio('b', '서울 성동구 2', 'pottery', { createdAt: '2026-12-01T00:00:00Z' }),
    studio('c', '서울 마포구 3', 'leather'),
    studio('d', '부산 해운대구 4', 'pottery'),
    studio('e', '제주 제주시 5', 'candle'),
    studio('hidden', '대구 중구 6', 'pottery', { isPrivate: true }),
    studio('odd-craft', '서울 마포구 7', 'unknown-craft'),
    studio('no-region', '주소 없음', 'pottery'),
  ];

  it('lists every region and craft that has studios, with how many, and nothing else', () => {
    const combos = landingCombos(workshops);
    const key = (c: { citySlug: string; craft: string }) => `${c.citySlug}/${c.craft}`;
    expect(combos.map(key).sort()).toEqual([
      'busan/all', 'busan/pottery', 'jeju/all', 'jeju/candle', 'seoul/all', 'seoul/leather', 'seoul/pottery',
    ]);
    expect(combos.find((c) => key(c) === 'seoul/pottery')?.count).toBe(2);
    // the page of the whole region counts every studio there, whatever its craft ("odd-craft" is in Seoul too)
    expect(combos.find((c) => key(c) === 'seoul/all')?.count).toBe(4);
  });

  it('knows when a page last changed', () => {
    expect(landingCombos(workshops).find((c) => c.citySlug === 'seoul' && c.craft === 'pottery')?.lastModified).toBe('2026-12-01T00:00:00Z');
  });

  it('puts the busiest pages first', () => {
    expect(landingCombos(workshops)[0]).toMatchObject({ citySlug: 'seoul', craft: 'all', count: 4 });
  });

  it('gives a studio the page it belongs to, or none', () => {
    expect(landingPathFor(studio('x', '부산 해운대구', 'pottery'))).toBe('/explore/busan/pottery');
    expect(landingPathFor(studio('x', '주소 없음', 'pottery'))).toBeNull();
    // a craft without a page of its own still belongs to the page of its region
    expect(landingPathFor(studio('x', '서울 마포구', 'unknown-craft'))).toBe('/explore/seoul/all');
    expect(landingPathFor(studio('x', '서울 마포구', 'GLASS'))).toBe('/explore/seoul/glass');
  });

  it('links to neighbours that really have studios', () => {
    const current = parseLanding('seoul', 'pottery')!;
    const related = relatedLandings(landingCombos(workshops), current);
    // other crafts of the region (not the "all" page) and the same craft elsewhere
    expect(related.sameCity.map((c) => c.craft)).toEqual(['leather']);
    expect(related.sameCraft.map((c) => c.citySlug)).toEqual(['busan']);
  });
});

describe('texts', () => {
  it('write the heading the way people search for it', () => {
    expect(landingHeading('서울', '도자기', 'ko')).toBe('서울 도자기 원데이클래스 공방');
    expect(landingHeading('Busan', 'Leather', 'en')).toBe('Leather workshops and one-day classes in Busan');
    expect(landingHeading('ソウル', '陶芸', 'ja')).toContain('ソウル');
    expect(landingHeading('首尔', '陶艺', 'zh')).toContain('首尔');
  });

  it('say how many studios there are in the title, and drop the number when there are none', () => {
    expect(landingTitle('서울', '도자기', 12, 'ko')).toContain('12곳');
    expect(landingTitle('서울', '도자기', 0, 'ko')).not.toMatch(/\d/);
    expect(landingTitle('Seoul', 'Pottery', 3, 'en')).toContain('(3)');
  });

  it('write the heading of a whole-region page without repeating the word "studio"', () => {
    expect(landingHeading('서울', '다양한', 'ko', ALL_CRAFTS)).toBe('서울 공방 원데이클래스');
    expect(landingHeading('Busan', 'Craft', 'en', ALL_CRAFTS)).toBe('Craft workshops and one-day classes in Busan');
    expect(landingTitle('서울', '다양한', 20, 'ko', ALL_CRAFTS)).toBe('서울 공방 원데이클래스 20곳 | 아트플로우맵');
  });

  it('read naturally on the whole-region page', () => {
    expect(landingDescription('서울', ALL_CRAFTS, '다양한', 12, 'ko')).toContain('서울의 다양한 공방 12곳의');
    expect(landingIntro('서울', ALL_CRAFTS, '다양한', 12, 0, 'ko')[0]).toContain('다양한 공방 12곳');
  });

  it('write an intro with the numbers, in every language', () => {
    for (const locale of LOCALES) {
      const region = regionLabel(KOREA_REGIONS.find((r) => r.key === '서울')!, locale);
      const craft = craftLabel('pottery', locale);
      const [first, second] = landingIntro(region, 'pottery', craft, 5, 2, locale);
      expect(first, locale).toContain(region);
      expect(first, locale).toContain('5');
      expect(second, locale).toContain('2');
    }
  });

  it('are honest when a region has no studio yet', () => {
    const [first, second] = landingIntro('서울', 'pottery', '도자기', 0, 0, 'ko');
    expect(first).toContain('아직 등록 중');
    expect(second).toContain('곧 소개');
  });
});
