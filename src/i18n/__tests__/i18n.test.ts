import { describe, expect, it } from 'vitest';
import ko from '../ko.json';
import en from '../en.json';
import ja from '../ja.json';
import zh from '../zh.json';

const locales = { ko, en, ja, zh } as const;

// "a.b.c" keys of a nested JSON object
const flatten = (obj: unknown, prefix = ''): string[] =>
  Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

const keysOf = (l: keyof typeof locales) => new Set(flatten(locales[l]));

describe('translations', () => {
  it('has the same keys in every language', () => {
    const reference = keysOf('ko');
    for (const name of ['en', 'ja', 'zh'] as const) {
      const keys = keysOf(name);
      const missing = [...reference].filter((k) => !keys.has(k));
      const extra = [...keys].filter((k) => !reference.has(k));
      expect({ locale: name, missing, extra }).toEqual({ locale: name, missing: [], extra: [] });
    }
  });

  it('has a non-empty text for every nearby key in every language', () => {
    for (const [name, data] of Object.entries(locales)) {
      const nearby = (data as unknown as { nearby: Record<string, string> }).nearby;
      expect(Object.keys(nearby).length, name).toBeGreaterThanOrEqual(10);
      for (const [key, text] of Object.entries(nearby)) {
        expect(text.trim(), `${name}.nearby.${key}`).not.toBe('');
      }
    }
  });

  it('keeps the {km} placeholder in the radius texts of every language', () => {
    for (const [name, data] of Object.entries(locales)) {
      const nearby = (data as unknown as { nearby: Record<string, string> }).nearby;
      expect(nearby.radius_note, name).toContain('{km}');
      expect(nearby.far_hint, name).toContain('{km}');
    }
  });
});
