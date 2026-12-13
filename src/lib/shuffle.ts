// ==========================================
// A repeatable shuffle: the same items and the same seed always give the same order, on the server and in the browser.
// Used to rotate the default studio list once a day so that no studio sits at the top forever (list position, not
// popularity, was driving the click ranking).
// ==========================================

/** 32-bit hash of a text (FNV-1a), the starting point of the generator */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small, fast, well-spread random numbers from a 32-bit start (mulberry32) */
function makeRandom(start: number): () => number {
  let a = start;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a new array with the items in an order decided only by the seed and the items' ids.
 * The input order does not matter (items are sorted by id first) and the input is not changed.
 */
export function shuffleBySeed<T extends { id: string }>(items: readonly T[], seed: string): T[] {
  const result = [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const random = makeRandom(hashSeed(seed));
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
