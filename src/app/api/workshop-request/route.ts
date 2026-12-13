// ==========================================
// POST /api/workshop-request — a visitor asks for a class at a studio that has no fixed class times yet.
//
//  - the check that counts happens here (the form only checks early): email, dates after today, party 1-20, language
//  - the studio must exist and be public (a made-up or private slug is refused)
//  - saved in the existing inquiries table (category 'workshop_request', content in the fixed format of
//    lib/workshopRequest.ts). Saving is all this route does: the operator's push is sent separately by the
//    database webhook on inquiries (see /api/push), so a push problem can never make a submission fail.
//  - spam: a hidden "website" field that people never fill, and a few requests per address per ten minutes
//  - no secrets: the row is written with the visitor's own session (or anonymously), through the same RLS rules as before
// ==========================================
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getWorkshopBySlug } from '@/lib/database';
import { getCaller, rateLimit } from '@/lib/serverAuth';
import {
  REQUEST_CATEGORY,
  buildRequestContent,
  requestTitle,
  validateWorkshopRequest,
  type RequestLanguage,
} from '@/lib/workshopRequest';

export const dynamic = 'force-dynamic';

const MAX_BODY_CHARS = 10_000;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: 'not_configured' }, { status: 503 });

  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!rateLimit(`workshop-request:${ip}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'too_large' }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  // Honeypot: a person never sees this field. Pretend it worked so a bot learns nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') return NextResponse.json({ ok: true });

  const input = {
    name: str(body.name, 100),
    email: str(body.email, 254),
    studioSlug: str(body.studioSlug, 200),
    preferredDate1: str(body.preferredDate1, 10),
    preferredDate2: str(body.preferredDate2, 10),
    partySize: body.partySize,
    language: str(body.language, 20),
    message: typeof body.message === 'string' ? body.message.trim() : '',
  };

  const result = validateWorkshopRequest(input);
  if (!result.ok) return NextResponse.json({ error: 'validation', errors: result.errors }, { status: 400 });

  const studio = await getWorkshopBySlug(input.studioSlug);
  if (!studio || studio.isPrivate) {
    return NextResponse.json({ error: 'validation', errors: { studio: 'studio_missing' } }, { status: 400 });
  }

  const partySize = Number(input.partySize);
  const studioName = studio.name.ko || studio.name.en || studio.name.ja || studio.name.zh || input.studioSlug;
  const slug = studio.slug || studio.id;

  const token = request.headers.get('authorization')?.startsWith('Bearer ')
    ? request.headers.get('authorization')!.slice('Bearer '.length)
    : null;
  const caller = token ? await getCaller(request) : null;
  const client = createClient(url, anonKey, {
    ...(caller && token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await client.from('inquiries').insert({
    user_id: caller?.id ?? null,
    user_name: input.name,
    user_email: input.email,
    title: requestTitle(studioName, partySize, input.preferredDate1),
    category: REQUEST_CATEGORY,
    content: buildRequestContent({
      studioSlug: slug,
      preferredDate1: input.preferredDate1,
      preferredDate2: input.preferredDate2,
      partySize,
      language: input.language as RequestLanguage,
      message: input.message,
    }),
    status: 'pending',
  });

  if (error) {
    console.error('workshop request not saved', error.message);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, studio: slug });
}
