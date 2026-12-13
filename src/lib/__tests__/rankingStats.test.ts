import { describe, expect, it } from 'vitest';
import { buildRankingRows, countRequestsBySlug, isSmallSample } from '../rankingStats';
import { buildRequestContent } from '../workshopRequest';

const content = (slug: string) =>
  buildRequestContent({ studioSlug: slug, preferredDate1: '2026-12-20', preferredDate2: '', partySize: 2, language: 'English', message: '' });

describe('countRequestsBySlug', () => {
  it('counts class requests per studio slug', () => {
    const counts = countRequestsBySlug([
      { category: 'workshop_request', content: content('a-studio') },
      { category: 'workshop_request', content: content('a-studio') },
      { category: 'workshop_request', content: content('b-studio') },
    ]);
    expect(counts).toEqual({ 'a-studio': 2, 'b-studio': 1 });
  });

  it('ignores other categories, unreadable content and a missing slug', () => {
    const counts = countRequestsBySlug([
      { category: 'booking', content: content('a-studio') },
      { category: 'workshop_request', content: 'garbage' },
      { category: 'workshop_request', content: content('') },
      { category: 'workshop_request', content: content('c-studio') },
    ]);
    expect(counts).toEqual({ 'c-studio': 1 });
  });

  it('is empty for no rows', () => {
    expect(countRequestsBySlug([])).toEqual({});
  });
});

describe('buildRankingRows', () => {
  const name = { ko: '공방', en: 'Studio', ja: '', zh: '' };
  const ws = [
    { id: 'id-a', slug: 'a-studio', name, region: 'korea' as const },
    { id: 'id-b', slug: 'b-studio', name, region: 'korea' as const },
    { id: 'id-c', slug: undefined, name, region: 'korea' as const },
  ];

  it('puts the three numbers side by side and orders by visitors, then clicks, then requests', () => {
    const rows = buildRankingRows(
      ws,
      [
        { workshop_id: 'id-a', unique_visitors: 3, clicks: 9 },
        { workshop_id: 'id-b', unique_visitors: 5, clicks: 6 },
      ],
      { 'a-studio': 2, 'id-c': 4 },
    );
    expect(rows.map((r) => r.slug)).toEqual(['b-studio', 'a-studio', 'id-c']);
    expect(rows[0]).toMatchObject({ uniqueVisitors: 5, clicks: 6, requests: 0 });
    expect(rows[1]).toMatchObject({ uniqueVisitors: 3, clicks: 9, requests: 2 });
    // no slug yet: the request is found by the id
    expect(rows[2]).toMatchObject({ uniqueVisitors: 0, clicks: 0, requests: 4 });
  });

  it('never mixes the numbers into one score', () => {
    const [row] = buildRankingRows(ws.slice(0, 1), [{ workshop_id: 'id-a', unique_visitors: 1, clicks: 2 }], { 'a-studio': 3 });
    expect(Object.keys(row)).not.toContain('score');
  });

  it('tolerates numbers sent as text and studios without activity', () => {
    const rows = buildRankingRows(ws, [{ workshop_id: 'id-a', unique_visitors: '4' as unknown as number, clicks: '7' as unknown as number }], {});
    expect(rows[0]).toMatchObject({ slug: 'a-studio', uniqueVisitors: 4, clicks: 7 });
    expect(rows).toHaveLength(3);
  });
});

describe('isSmallSample', () => {
  it('is true below 30 visitors', () => {
    expect(isSmallSample(0)).toBe(true);
    expect(isSmallSample(29)).toBe(true);
    expect(isSmallSample(30)).toBe(false);
  });
});
