// ==========================================
// Fire-and-forget calls to anonymous-safe database functions.
//
// Links on this site navigate with a full page load, which can cancel an ordinary request that has just been sent.
// `keepalive` lets the browser finish the request even while the page is being left.
// Only functions that anyone may call (and that validate their input) should be used here.
// ==========================================
import { isSupabaseConfigured } from './supabase';

export function postRpc(functionName: string, args: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !isSupabaseConfigured) return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;

  try {
    void fetch(`${url}/rest/v1/rpc/${functionName}`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    }).catch(() => undefined);
  } catch {
    // never get in the visitor's way
  }
}
