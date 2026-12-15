import { beforeEach, describe, expect, it, vi } from 'vitest';

const eq = vi.fn();
const update = vi.fn(() => ({ eq }));
const getSession = vi.fn();

vi.mock('../supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { getSession: () => getSession() }, from: () => ({ update }) },
}));

import { saveMyLocale } from '../database';

beforeEach(() => {
  eq.mockReset().mockResolvedValue({ error: null });
  update.mockClear();
  getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'me' } } } });
});

describe('saveMyLocale', () => {
  it('updates only the signed-in user, only the language', async () => {
    await saveMyLocale('ja');
    expect(update).toHaveBeenCalledWith({ preferred_locale: 'ja' });
    expect(eq).toHaveBeenCalledWith('id', 'me');
  });

  it('ignores other values and visitors who are not signed in', async () => {
    await saveMyLocale('fr');
    getSession.mockResolvedValue({ data: { session: null } });
    await saveMyLocale('en');
    expect(update).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    eq.mockRejectedValue(new Error('offline'));
    await expect(saveMyLocale('en')).resolves.toBeUndefined();
  });
});
