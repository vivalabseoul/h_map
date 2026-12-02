import { describe, expect, it } from 'vitest';
import { plainText } from '../text';
import { buildSeoTitle, eventDescription, generateLocalBusinessSchema, homeHeading, privateWorkshopMetadata, workshopDescription } from '../seo';
import type { Workshop } from '@/types';

describe('plainText', () => {
  it('turns fancy lettering into ordinary letters (the case from a real studio description)', () => {
    expect(plainText('𝚜𝚒𝚕𝚟𝚎𝚛 • 𝚋𝚛𝚊𝚜𝚜 𝚌𝚛𝚊𝚏𝚝')).toBe('silver • brass craft');
    expect(plainText('𝐀𝐳𝐢𝐭 𝐍𝐮𝐫𝐢𝐝𝐚')).toBe('Azit Nurida');
    expect(plainText('𝓛𝓾𝓷𝓪𝓷𝓽')).toBe('Lunant');
  });

  it('folds full-width characters and symbols', () => {
    expect(plainText('ＡＢＣ　１２３')).toBe('ABC 123');
    expect(plainText('㈜아트')).toBe('(주)아트');
  });

  it('drops invisible characters and folds whitespace and line breaks', () => {
    expect(plainText('a​b﻿c')).toBe('abc');
    expect(plainText('line one\n\nline   two\t end ')).toBe('line one line two end');
    expect(plainText('  trim  ')).toBe('trim');
  });

  it('leaves Korean, Japanese, Chinese and normal punctuation alone', () => {
    expect(plainText('손으로 만드는 캔들 · 향수 공방')).toBe('손으로 만드는 캔들 · 향수 공방');
    expect(plainText('陶芸体験、ワンデイクラス')).toBe('陶芸体験、ワンデイクラス');
    expect(plainText('手作工坊，一日体验课')).toBe('手作工坊，一日体验课');
  });

  it('copes with nothing', () => {
    expect(plainText('')).toBe('');
    expect(plainText(null)).toBe('');
    expect(plainText(undefined)).toBe('');
  });
});

describe('titles, descriptions and structured data use plain text', () => {
  const fancy = '𝚜𝚒𝚕𝚟𝚎𝚛 • 𝚋𝚛𝚊𝚜𝚜 𝚌𝚛𝚊𝚏𝚝';

  it('in the meta description of a studio', () => {
    const text = workshopDescription('𝐀𝐳𝐢𝐭 𝐍𝐮𝐫𝐢𝐝𝐚', '서울', fancy, 'ko');
    expect(text).toContain('Azit Nurida');
    expect(text).toContain('silver • brass craft');
    expect(text).not.toMatch(/[\u{1D400}-\u{1D7FF}]/u);
  });

  it('in the meta description of an event and in the title', () => {
    expect(eventDescription('𝐅𝐞𝐬𝐭', 'Seoul', '', fancy, 'en')).not.toMatch(/[\u{1D400}-\u{1D7FF}]/u);
    expect(buildSeoTitle({ name: '𝐀𝐳𝐢𝐭', city: 'Seoul', locale: 'en' })).toContain('Azit');
  });

  it('in the structured data of a studio', () => {
    const workshop = {
      id: 'w1', slug: 'azit', name: { ko: '𝐀𝐳𝐢𝐭', en: '𝐀𝐳𝐢𝐭', ja: '', zh: '' },
      description: { ko: fancy, en: fancy, ja: '', zh: '' }, address: { ko: '서울', en: 'Seoul', ja: '', zh: '' },
      lat: 37, lng: 127, images: [], rating: 0, reviewCount: 0, category: 'jewelry',
    } as unknown as Workshop;
    const schema = generateLocalBusinessSchema(workshop, 'en');
    expect(schema.name).toBe('Azit');
    expect(schema.description).toBe('silver • brass craft');
  });
});

describe('private studio and home heading', () => {
  it('shows a private studio with a title in the visitor language and keeps it out of search results', () => {
    expect(String(privateWorkshopMetadata('ko').title)).toContain('비공개');
    expect(String(privateWorkshopMetadata('en').title)).toContain('Private');
    expect(privateWorkshopMetadata('ja').robots).toEqual({ index: false, follow: false });
  });

  it('has a home heading in every language', () => {
    for (const locale of ['ko', 'en', 'ja', 'zh'] as const) expect(homeHeading(locale).length).toBeGreaterThan(8);
  });
});
