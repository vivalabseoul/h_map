import { describe, expect, it } from 'vitest';
import { shuffleBySeed } from '../shuffle';

const items = Array.from({ length: 30 }, (_, i) => ({ id: `id-${String(i).padStart(2, '0')}`, n: i }));
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('shuffleBySeed', () => {
  it('gives the same order for the same seed', () => {
    expect(ids(shuffleBySeed(items, '2026-12-14'))).toEqual(ids(shuffleBySeed(items, '2026-12-14')));
  });

  it('does not depend on the order the items arrive in', () => {
    const reversed = [...items].reverse();
    const mixed = [...items.slice(10), ...items.slice(0, 10)];
    const expected = ids(shuffleBySeed(items, 'seed'));
    expect(ids(shuffleBySeed(reversed, 'seed'))).toEqual(expected);
    expect(ids(shuffleBySeed(mixed, 'seed'))).toEqual(expected);
  });

  it('gives a different order for different seeds', () => {
    const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d) => ids(shuffleBySeed(items, d)).join());
    expect(new Set(days).size).toBe(days.length);
  });

  it('keeps every item exactly once', () => {
    const out = shuffleBySeed(items, 'x');
    expect(out).toHaveLength(items.length);
    expect(new Set(ids(out)).size).toBe(items.length);
    expect([...ids(out)].sort()).toEqual([...ids(items)].sort());
  });

  it('does not change the input', () => {
    const copy = [...items];
    shuffleBySeed(items, 'x');
    expect(items).toEqual(copy);
  });

  it('handles an empty list and a single item', () => {
    expect(shuffleBySeed([], 'x')).toEqual([]);
    const one = [{ id: 'a' }];
    expect(shuffleBySeed(one, 'x')).toEqual(one);
    expect(shuffleBySeed(one, 'x')).not.toBe(one);
  });

  it('is not stuck: the first place is held by different studios on different days', () => {
    const firsts = new Set(Array.from({ length: 40 }, (_, d) => shuffleBySeed(items, `2026-12-${d}`)[0].id));
    expect(firsts.size).toBeGreaterThan(10);
  });
});
