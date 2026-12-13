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
import { parseInquiryWebhook, parseWebhookBody, secretsMatch, type PushRecord } from '@/lib/pushMessage';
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

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const record = parseWebhookBody(body);
  const inquiry = record ? null : parseInquiryWebhook(body);
  if (!record && !inquiry) {
    // a webhook for some other new row (for example an ordinary inquiry) is fine: nothing to send
    const table = (body as { table?: unknown } | null)?.table;
    if (table === 'inquiries') return NextResponse.json({ skipped: 'not a class request' });
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Whose phones, and what they are told
  let tokens: { token: string; payload: PushRecord }[] = [];
  if (record) {
    if (!rateLimit(`push:${record.user_id}`, 10, 60_000)) {
      return NextResponse.json({ skipped: 'rate limited' });
    }
    const { data: rows, error } = await admin.from('device_tokens').select('token').eq('user_id', record.user_id);
    if (error) return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });
    tokens = (rows || []).map((r) => ({ token: r.token as string, payload: record }));
  } else if (inquiry) {
    // A class request goes to the operators (super admins and managers). The public form can be spammed,
    // so this is limited to 20 pushes a minute in all.
    if (!rateLimit('push:inquiries', 20, 60_000)) return NextResponse.json({ skipped: 'rate limited' });
    const { data: staff, error: staffError } = await admin
      .from('users')
      .select('id')
      .in('role', ['super_admin', 'manager'])
      .or('disabled.is.null,disabled.eq.false');
    if (staffError) return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });
    const ids = (staff || []).map((u) => u.id as string);
    if (ids.length === 0) return NextResponse.json({ sent: 0, removed: 0 });
    const { data: rows, error } = await admin.from('device_tokens').select('token, user_id').in('user_id', ids);
    if (error) return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });
    tokens = (rows || []).map((r) => ({
      token: r.token as string,
      payload: { user_id: r.user_id as string, title: inquiry.title, message: inquiry.message, link_url: inquiry.link_url },
    }));
  }

  let sent = 0;
  const dead: string[] = [];
  for (const { token, payload } of tokens) {
    try {
      const result = await sendPush(account, token, payload);
      if (result === 'sent') sent += 1;
      else if (result === 'dead-token') dead.push(token);
    } catch (e) {
      console.error('push failed', e instanceof Error ? e.message : e);
    }
  }

  if (dead.length > 0) await admin.from('device_tokens').delete().in('token', dead);
  return NextResponse.json({ sent, removed: dead.length });
}
