// ==========================================
// Pure helpers for app push notifications (no network, no secrets): what a push says, where it leads,
// whether a request is genuine, and whether a delivery failure means the phone's address is dead.
// Used by the /api/push route and covered by tests.
// ==========================================
import { createHash, timingSafeEqual } from 'node:crypto';
import { safePushPath } from './pushPath';
import { REQUEST_CATEGORY, parseRequestContent } from './workshopRequest';

export { safePushPath };

/** The row of public.notifications that a push is made from. */
export interface PushRecord {
  user_id: string;
  title: string;
  message: string;
  link_url?: string | null;
}

export const PUSH_CHANNEL_ID = 'booking';
export const PUSH_TITLE_MAX = 100;
export const PUSH_BODY_MAX = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the Supabase "Database Webhook" body of a new notifications row. Anything else is rejected. */
export function parseWebhookBody(body: unknown): PushRecord | null {
  if (!body || typeof body !== 'object') return null;
  const payload = body as { type?: unknown; table?: unknown; record?: unknown };
  if (payload.type !== 'INSERT' || payload.table !== 'notifications') return null;
  const record = payload.record as Partial<PushRecord> | null | undefined;
  if (!record || typeof record.user_id !== 'string' || !UUID_RE.test(record.user_id)) return null;
  if (typeof record.title !== 'string' || !record.title.trim()) return null;
  return {
    user_id: record.user_id,
    title: record.title,
    message: typeof record.message === 'string' ? record.message : '',
    link_url: typeof record.link_url === 'string' ? record.link_url : null,
  };
}

/** What an operator's phone is told about a new class request (a Supabase webhook on a new inquiries row). */
export interface InquiryPush {
  title: string;
  message: string;
  link_url: string;
}

/** Reads the webhook body of a new inquiries row. Only class requests make a push; anything else gives null. */
export function parseInquiryWebhook(body: unknown): InquiryPush | null {
  if (!body || typeof body !== 'object') return null;
  const payload = body as { type?: unknown; table?: unknown; record?: unknown };
  if (payload.type !== 'INSERT' || payload.table !== 'inquiries') return null;
  const record = payload.record as { category?: unknown; title?: unknown; content?: unknown } | null | undefined;
  if (!record || record.category !== REQUEST_CATEGORY) return null;
  if (typeof record.title !== 'string' || !record.title.trim()) return null;
  const request = typeof record.content === 'string' ? parseRequestContent(record.content) : null;
  const dates = request ? [request.preferredDate1, request.preferredDate2].filter(Boolean).join(', ') : '';
  return {
    title: record.title,
    message: request ? `희망 ${dates} · ${request.language}` : '새 클래스 요청이 도착했어요',
    link_url: '/admin/inquiries',
  };
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The FCM HTTP v1 message for one phone. */
export function buildFcmMessage(token: string, record: PushRecord, color = '#FA7E55') {
  return {
    message: {
      token,
      notification: { title: cut(record.title.trim(), PUSH_TITLE_MAX), body: cut(record.message.trim(), PUSH_BODY_MAX) },
      data: { url: safePushPath(record.link_url) },
      android: {
        priority: 'HIGH',
        notification: { channel_id: PUSH_CHANNEL_ID, icon: 'ic_stat_notification', color },
      },
    },
  };
}

/**
 * Did FCM say this phone address no longer exists (app removed, token rotated)?
 * Those tokens are deleted so they are not tried again. Other failures (quota, outage) keep the token.
 */
export function isDeadTokenResponse(status: number, body: unknown): boolean {
  if (status === 404) return true;
  const error = (body as { error?: { status?: string; details?: { errorCode?: string }[] } } | null)?.error;
  if (!error) return false;
  if (error.details?.some((d) => d.errorCode === 'UNREGISTERED')) return true;
  return status === 400 && error.status === 'INVALID_ARGUMENT' && Boolean(error.details?.some((d) => d.errorCode === 'INVALID_ARGUMENT'));
}

/** Constant-time comparison of the webhook secret (a missing secret never matches). */
export function secretsMatch(received: string | null | undefined, expected: string | null | undefined): boolean {
  if (!received || !expected) return false;
  const a = createHash('sha256').update(received).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
