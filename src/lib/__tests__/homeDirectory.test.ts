import { describe, expect, it } from 'vitest';
import { buildDirectory, nameOrder, studioName } from '../homeDirectory';
import type { Workshop } from '@/types';

const w = (over: Partial<Workshop>): Workshop =>
  ({
    id: 'id-' + Math.random().toString(36).slice(2, 8),
    slug: undefined,
    name: { ko: '', en: '', ja: '', zh: '' },
    category: 'pottery',
    address: { ko: '서울 마포구', en: '', ja: '', zh: '' },
    status: 'active',
    isPrivate: false,
    ...over,
  }) as Workshop;

describe('studioName', () => {
  const both = { ko: '아지트', en: 'Azit', ja: '', zh: '' };
  it('tries the page language, then English, then Korean', () => {
    expect(studioName({ name: { ...both, ja: 'アジト' } }, 'ja')).toBe('アジト');
    expect(studioName({ name: both }, 'ja')).toBe('Azit');
    expect(studioName({ name: { ko: '아지트', en: '', ja: '', zh: '' } }, 'zh')).toBe('아지트');
  });
  it('on a Korean page goes Korean, then English (never ja or zh)', () => {
    expect(nameOrder('ko')).toEqual(['ko', 'en']);
    expect(studioName({ name: { ko: '', en: 'Azit', ja: 'アジト', zh: '' } }, 'ko')).toBe('Azit');
    expect(studioName({ name: { ko: '', en: '', ja: 'アジト', zh: '' } }, 'ko')).toBe('');
  });
  it('cleans fancy lettering', () => {
    expect(studioName({ name: { ko: '', en: '𝚂𝚒𝚕𝚟𝚎𝚛', ja: '', zh: '' } }, 'en')).toBe('Silver');
  });
});

describe('buildDirectory', () => {
  const studios = [
    w({ slug: 'b-studio', name: { ko: '비 공방', en: 'B Studio', ja: '', zh: '' } }),
    w({ slug: 'a-studio', name: { ko: '가 공방', en: 'A Studio', ja: '', zh: '' } }),
    w({ slug: 'busan-one', name: { ko: '부산 공방', en: '', ja: '', zh: '' }, address: { ko: '부산 해운대구', en: '', ja: '', zh: '' }, category: 'Wood Working' }),
    w({ slug: 'hidden', name: { ko: '숨김', en: 'Hidden', ja: '', zh: '' }, isPrivate: true }),
    w({ slug: 'waiting', name: { ko: '대기', en: 'Waiting', ja: '', zh: '' }, status: 'pending' }),
    w({ slug: 'nameless', name: { ko: '', en: '', ja: '', zh: '' } }),
    w({ slug: 'abroad', name: { ko: '', en: 'Tokyo Studio', ja: '', zh: '' }, address: { ko: '', en: 'Tokyo, Japan', ja: '', zh: '' } }),
  ];

  it('lists only public, approved studios that have a name', () => {
    const { total, groups } = buildDirectory(studios, 'en');
    expect(total).toBe(4);
    const all = groups.flatMap((g) => g.studios.map((s) => s.name));
    expect(all).not.toContain('Hidden');
    expect(all).not.toContain('Waiting');
    expect(all).toHaveLength(4);
  });

  it('groups by region in the usual region order, others last, names sorted', () => {
    const { groups } = buildDirectory(studios, 'en');
    expect(groups.map((g) => g.label)).toEqual(['Seoul', 'Busan', 'Other regions']);
    expect(groups[0].studios.map((s) => s.name)).toEqual(['A Studio', 'B Studio']);
  });

  it('labels in the page language and links to the studio page of that language', () => {
    const { groups } = buildDirectory(studios, 'ko');
    expect(groups[0].label).toBe('서울');
    expect(groups[0].studios[0]).toEqual({ name: '가 공방', craft: '도자기', href: '/ko/workshops/a-studio' });
    // a craft with no translation keeps the way it was typed
    const busan = groups.find((g) => g.key === '부산')!;
    expect(busan.studios[0].href).toBe('/ko/workshops/busan-one');
  });

  it('uses the id when a studio has no slug yet, and is empty for no studios', () => {
    const { groups } = buildDirectory([w({ id: 'abc-123', name: { ko: '공방', en: '', ja: '', zh: '' } })], 'ko');
    expect(groups[0].studios[0].href).toBe('/ko/workshops/abc-123');
    expect(buildDirectory([], 'en')).toEqual({ total: 0, groups: [] });
  });
});
