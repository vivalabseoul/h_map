import { describe, expect, it } from 'vitest';
import { daysBetween, fetchAllRows, groupPageViewsByDay, kstDayOf, kstRange, PAGE_SIZE } from '../dailyStats';

describe('Korea days', () => {
  it('puts 23:30 UTC on the next Korea day', () => {
    expect(kstDayOf('2026-12-27T23:30:00Z')).toBe('2026-12-28');
    expect(kstDayOf('2026-12-28T14:59:59Z')).toBe('2026-12-28');
    expect(kstDayOf('2026-12-28T15:00:00Z')).toBe('2026-12-29');
  });

  it('lists every day of a range', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('asks for whole Korea days', () => {
    expect(kstRange('2026-12-21', '2026-12-28')).toEqual({ from: '2026-12-21T00:00:00+09:00', to: '2026-12-28T23:59:59.999+09:00' });
  });
});

describe('groupPageViewsByDay', () => {
  const rows = [
    { created_at: '2026-12-27T20:00:00Z', visitor_id: 'a' }, // 12/28 in Korea
    { created_at: '2026-12-28T01:00:00Z', visitor_id: 'a' },
    { created_at: '2026-12-28T02:00:00Z', visitor_id: 'b' },
    { created_at: '2026-12-26T02:00:00Z', visitor_id: 'c' },
  ];

  it('counts views and distinct visitors per day, newest first, with empty days as 0', () => {
    expect(groupPageViewsByDay(rows, '2026-12-26', '2026-12-28')).toEqual([
      { date: '2026-12-28', label: '12/28', pv: 3, uv: 2 },
      { date: '2026-12-27', label: '12/27', pv: 0, uv: 0 },
      { date: '2026-12-26', label: '12/26', pv: 1, uv: 1 },
    ]);
  });
});

describe('fetchAllRows', () => {
  it('keeps reading past the 1000 row limit', async () => {
    const total = PAGE_SIZE * 2 + 5;
    const ranges: [number, number][] = [];
    const { data } = await fetchAllRows<number>(async (from, to) => {
      ranges.push([from, to]);
      return { data: Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, i) => from + i), error: null };
    });
    expect(data).toHaveLength(total);
    expect(ranges).toHaveLength(3);
  });

  it('reports an error instead of half the rows', async () => {
    const result = await fetchAllRows<number>(async (from) =>
      from === 0 ? { data: new Array(PAGE_SIZE).fill(1), error: null } : { data: null, error: new Error('boom') },
    );
    expect(result.data).toBeNull();
  });
});
