import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isInternalPath, saveReturnPath, takeReturnPath, RETURN_PATH_TTL_MS } from '../returnPath';

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('return path', () => {
  it('accepts paths inside the site', () => {
    expect(isInternalPath('/en/workshops/azit?book=123')).toBe(true);
  });

  it.each(['//evil.com', '/\\evil.com', 'javascript:alert(1)', 'https://evil.com', '/\t/evil.com', 'evil.com', ''])(
    'rejects %j',
    (path) => {
      expect(isInternalPath(path)).toBe(false);
      saveReturnPath(path);
      expect(takeReturnPath()).toBeNull();
    },
  );

  it('rejects a bad path that was written into storage by hand', () => {
    store.set('afm_return_to', JSON.stringify({ path: '//evil.com', at: Date.now() }));
    expect(takeReturnPath()).toBeNull();
  });

  it('can be used only once', () => {
    saveReturnPath('/ko/workshops/a');
    expect(takeReturnPath()).toBe('/ko/workshops/a');
    expect(takeReturnPath()).toBeNull();
  });

  it('expires after an hour', () => {
    saveReturnPath('/ko/workshops/a');
    vi.advanceTimersByTime(RETURN_PATH_TTL_MS + 1);
    expect(takeReturnPath()).toBeNull();
  });
});
