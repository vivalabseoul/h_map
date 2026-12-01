// ==========================================
// Event (festival / flea market) date status
// FleaMarket.date is "YYYY-MM-DD" or "YYYY-MM-DD ~ YYYY-MM-DD".
// A date that holds no readable day (empty, "상시", "Regular"...) is treated as a permanent event.
// ==========================================
import type { FleaMarket } from '@/types';

export type EventStatus = 'upcoming' | 'ongoing' | 'ended' | 'permanent';

const DAY_RE = /(\d{4})[-./](\d{1,2})[-./](\d{1,2})/g;

/** Today as YYYY-MM-DD in Korea time (the service is Korea-focused, and servers run in UTC). */
export function todayKst(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function toIso(y: string, m: string, d: string): string {
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/** First and last day found in the date text, or null when it has none. */
export function parseEventRange(date?: string | null): { start: string; end: string } | null {
  const days = Array.from(String(date || '').matchAll(DAY_RE), (m) => toIso(m[1], m[2], m[3]));
  if (days.length === 0) return null;
  return { start: days[0], end: days[days.length - 1] };
}

export function getEventStatus(date?: string | null, today: string = todayKst()): EventStatus {
  const range = parseEventRange(date);
  if (!range) return 'permanent';
  if (range.end < today) return 'ended';
  if (range.start > today) return 'upcoming';
  return 'ongoing';
}

/** Shown on maps and lists: not switched off by an admin and not over yet. */
export function isEventVisible(market: Pick<FleaMarket, 'date' | 'status'>, today?: string): boolean {
  if (market.status === 'inactive') return false;
  return getEventStatus(market.date, today) !== 'ended';
}
