import { beforeEach, describe, expect, it, vi } from 'vitest';

// The database refuses "insert then read back" for visitors who are not signed in (they may not read inquiries),
// so createInquiry must only insert.
const insert = vi.fn();
vi.mock('../supabase', () => ({ isSupabaseConfigured: true, supabase: { from: () => ({ insert }) } }));

const { createInquiry } = await import('../database');

const claim = {
  userId: 'guest',
  userName: 'Anna',
  userEmail: 'anna@example.com',
  title: '[공방 인수 신청] Studio',
  category: 'claim' as const,
  content: 'x',
};

describe('createInquiry', () => {
  beforeEach(() => insert.mockReset());

  it('inserts without asking for the row back, with no user for a guest', async () => {
    // a builder with no .select(): calling it would throw
    insert.mockResolvedValue({ error: null });
    await expect(createInquiry(claim)).resolves.toBeUndefined();
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: null, user_email: 'anna@example.com', category: 'claim', status: 'pending' }),
    );
  });

  it('keeps the account of a signed-in sender', async () => {
    insert.mockResolvedValue({ error: null });
    await createInquiry({ ...claim, userId: 'abc' });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'abc' }));
  });

  it('passes a refusal on to the form', async () => {
    insert.mockResolvedValue({ error: new Error('refused') });
    await expect(createInquiry(claim)).rejects.toThrow('refused');
  });
});
