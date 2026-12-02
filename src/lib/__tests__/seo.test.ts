import { describe, expect, it } from 'vitest';
import { homeMetadata, privatePageMetadata, staticPageMetadata, type StaticPageKey } from '../seo';
import ko from '../../i18n/ko.json';
import en from '../../i18n/en.json';
import ja from '../../i18n/ja.json';
import zh from '../../i18n/zh.json';

const SITE = 'https://www.artflowmap.com';
const LOCALES = ['ko', 'en', 'ja', 'zh'] as const;
const STATIC_KEYS: StaticPageKey[] = ['about', 'faq', 'contact', 'notices', 'privacy', 'terms', 'sitemap'];

const canonicalOf = (m: ReturnType<typeof homeMetadata>) => (m.alternates as { canonical?: string }).canonical;
const languagesOf = (m: ReturnType<typeof homeMetadata>) => (m.alternates as { languages?: Record<string, string> }).languages;

describe('static page metadata', () => {
  it('points the canonical at the page itself in the visitor language, never at the home page', () => {
    for (const key of STATIC_KEYS) {
      for (const locale of LOCALES) {
        const meta = staticPageMetadata(key, locale);
        expect(canonicalOf(meta), `${key} ${locale}`).toBe(`${SITE}/${locale}/${key}`);
      }
    }
  });

  it('lists all four language versions plus x-default', () => {
    const languages = languagesOf(staticPageMetadata('about', 'ko'));
    expect(languages).toEqual({
      ko: `${SITE}/ko/about`,
      en: `${SITE}/en/about`,
      ja: `${SITE}/ja/about`,
      zh: `${SITE}/zh/about`,
      'x-default': `${SITE}/en/about`,
    });
  });

  it('has its own title and description in every language', () => {
    const seen = new Set<string>();
    for (const key of STATIC_KEYS) {
      for (const locale of LOCALES) {
        const meta = staticPageMetadata(key, locale);
        expect(String(meta.title).length, `${key} ${locale} title`).toBeGreaterThan(5);
        expect(String(meta.description).length, `${key} ${locale} description`).toBeGreaterThan(10);
        seen.add(`${locale}|${meta.title}`);
      }
    }
    // no two pages share a title in the same language
    expect(seen.size).toBe(STATIC_KEYS.length * LOCALES.length);
  });
});

describe('home metadata', () => {
  it('uses the language home as canonical, without a trailing slash', () => {
    expect(canonicalOf(homeMetadata('ko'))).toBe(`${SITE}/ko`);
    expect(canonicalOf(homeMetadata('ja'))).toBe(`${SITE}/ja`);
    expect(languagesOf(homeMetadata('en'))?.zh).toBe(`${SITE}/zh`);
  });
});

describe('account pages', () => {
  it('stay out of search results', () => {
    for (const key of ['login', 'register', 'find-account', 'reset-password'] as const) {
      const meta = privatePageMetadata(key, 'ko');
      expect(meta.robots).toEqual({ index: false, follow: false });
    }
  });
});

describe('navigation texts', () => {
  it('has the market label in every language (it used to show the raw key)', () => {
    for (const data of [ko, en, ja, zh]) {
      expect((data as { nav: Record<string, string> }).nav.market).toBeTruthy();
    }
  });
});

import { eventDescription, regionNameFor, workshopDescription } from '../seo';

describe('region names for detail pages', () => {
  it('reads the region from the address in the visitor language (not a hard-coded "Seoul")', () => {
    expect(regionNameFor({ ko: '부산 해운대구 우동 1', en: '' }, 'ko')).toBe('부산');
    expect(regionNameFor({ ko: '부산 해운대구 우동 1', en: '' }, 'en')).toBe('Busan');
    expect(regionNameFor({ ko: '제주특별자치도 제주시 연동 1' }, 'ja')).toBe('済州');
    expect(regionNameFor({ ko: '경기 의정부시 시민로 450' }, 'zh')).toBe('京畿道');
  });

  it('says "Korea" in the visitor language when the address does not tell', () => {
    expect(regionNameFor({ ko: '' }, 'en')).toBe('Korea');
    expect(regionNameFor(null, 'ko')).toBe('한국');
    expect(regionNameFor(undefined, 'ja')).toBe('韓国');
    expect(regionNameFor('somewhere', 'zh')).toBe('韩国');
  });
});

describe('detail page descriptions', () => {
  it('are written in the visitor language, with the name, the region and the intro', () => {
    for (const locale of ['ko', 'en', 'ja', 'zh'] as const) {
      const text = workshopDescription('Lunant', '서울', '손으로 만드는 캔들', locale);
      expect(text).toContain('Lunant');
      expect(text).toContain('서울');
      expect(text).toContain('손으로 만드는 캔들');
    }
    expect(workshopDescription('Lunant', 'Seoul', '', 'en')).toMatch(/^See and book/);
    expect(workshopDescription('Lunant', '서울', '', 'ko')).toContain('원데이클래스');
  });

  it('shorten a long intro', () => {
    const text = workshopDescription('A', 'Seoul', 'x'.repeat(400), 'en');
    expect(text.length).toBeLessThan(300);
    expect(text.endsWith('...')).toBe(true);
  });

  it('mention the dates of an event', () => {
    expect(eventDescription('Winter Market', 'Seoul', '26.12.20', '', 'en')).toContain('26.12.20');
    expect(eventDescription('겨울 마켓', '서울', '상시 운영', '', 'ko')).toContain('상시 운영');
  });
});
