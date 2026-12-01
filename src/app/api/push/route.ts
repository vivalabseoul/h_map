// ==========================================
// POST /api/push — called by a Supabase Database Webhook whenever a row is added to public.notifications.
// Finds the phones of that user and sends them a push.
//
// Safety:
//  - only a request that carries the shared secret (x-push-secret) is accepted
//  - the body must look exactly like a notifications INSERT webhook
//  - a tapped push can only lead to a path inside the site
//  - at most 10 pushes per user per minute (in memory, per server instance)
//  - without the Firebase key / secret configured it does nothing
// ==========================================
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseWebhookBody, secretsMatch } from '@/lib/pushMessage';
import { readServiceAccount, sendPush } from '@/lib/fcm';
import { rateLimit } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_BODY_CHARS = 20_000;

export async function POST(request: Request) {
  const secret = process.env.PUSH_WEBHOOK_SECRET;
  const account = readServiceAccount();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secret || !account || !supabaseUrl || !serviceKey) {
    return NextResponse.json({ skipped: 'push is not configured' });
  }
  if (!secretsMatch(request.headers.get('x-push-secret'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'Too large' }, { status: 413 });

  let record;
  try {
    record = parseWebhookBody(JSON.parse(text));
  } catch {
    record = null;
  }
  if (!record) return NextResponse.json({ error: 'Bad request' }, { status: 400 });

  if (!rateLimit(`push:${record.user_id}`, 10, 60_000)) {
    return NextResponse.json({ skipped: 'rate limited' });
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: rows, error } = await admin.from('device_tokens').select('token').eq('user_id', record.user_id);
  if (error) return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });

  let sent = 0;
  const dead: string[] = [];
  for (const { token } of rows || []) {
    try {
      const result = await sendPush(account, token as string, record);
      if (result === 'sent') sent += 1;
      else if (result === 'dead-token') dead.push(token as string);
    } catch (e) {
      console.error('push failed', e instanceof Error ? e.message : e);
    }
  }

  if (dead.length > 0) await admin.from('device_tokens').delete().in('token', dead);
  return NextResponse.json({ sent, removed: dead.length });
}
