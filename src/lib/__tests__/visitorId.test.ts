import { describe, expect, it } from 'vitest';
import { normalizeVisitorId } from '../visitorId';

describe('normalizeVisitorId', () => {
  it('keeps a UUID and other plain ids', () => {
    expect(normalizeVisitorId('3f2b8c1e-9a4d-4e57-8f21-0c6d7a5b9e10')).toBe('3f2b8c1e-9a4d-4e57-8f21-0c6d7a5b9e10');
    expect(normalizeVisitorId('abcdefgh')).toBe('abcdefgh');
    expect(normalizeVisitorId('a'.repeat(64))).toBe('a'.repeat(64));
  });

  it('gives null for anything missing or malformed', () => {
    for (const bad of [null, undefined, '', 'short', 'a'.repeat(65), 'has space in it', 'semi;colon-1234', "quote'1234567", 'ünïcode-12345', '../../etc/x', 123, {}, []]) {
      expect(normalizeVisitorId(bad)).toBeNull();
    }
  });
});
