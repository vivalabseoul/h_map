// Server-only helper: tells whether a workshop exists but is hidden from anonymous readers (private / not active).
// It returns ONLY a boolean — no workshop data leaks.
//
// 1) Preferred: the `workshop_exists` database function (scripts/hidden_workshop_check.sql) — needs no secret key.
// 2) Fallback: the service role key, when the function is not installed yet.
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabase';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function isHiddenWorkshop(slugOrId: string): Promise<boolean> {
  if (supabase) {
    const { data, error } = await supabase.rpc('workshop_exists', { p_key: slugOrId });
    if (!error && typeof data === 'boolean') return data;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return false;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const column = UUID_RE.test(slugOrId) ? 'id' : 'slug';
  const { data } = await admin.from('workshops').select('id').eq(column, slugOrId).maybeSingle();
  return Boolean(data);
}
