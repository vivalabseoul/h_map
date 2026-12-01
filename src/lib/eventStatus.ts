// ==========================================
// Event (festival / flea market) date status
// FleaMarket.date is "YYYY-MM-DD" or "YYYY-MM-DD ~ YYYY-MM-DD".
// A date that holds no readable day (empty, "상시", "Regular"...) is treated as a permanent event.
// ==========================================
import type { FleaMarket, Locale } from '@/types';

export type EventStatus = 'upcoming' | 'ongoing' | 'ended' | 'permanent';

/** An event running at least this many days (and already started) is treated as permanent. */
export const PERMANENT_MIN_DAYS = 300;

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
  // a year-round programme is effectively permanent even though it has dates
  if (dayDiff(range.start, range.end) >= PERMANENT_MIN_DAYS) return 'permanent';
  return 'ongoing';
}

/** Shown on maps and lists: not switched off by an admin and not over yet. */
export function isEventVisible(market: Pick<FleaMarket, 'date' | 'status'>, today?: string): boolean {
  if (market.status === 'inactive') return false;
  return getEventStatus(market.date, today) !== 'ended';
}

// ------------------------------------------
// Labels shown next to an event's date
// ------------------------------------------
export type EventBadgeTone = 'permanent' | 'ongoing' | 'soon' | 'upcoming';

export interface EventBadge {
  tone: EventBadgeTone;
  label: string;
}

/** Stored in FleaMarket.date for an event with no fixed period. Anything without a readable day counts as permanent. */
export const PERMANENT_DATE = '상시';

const PERMANENT_LABEL: Record<Locale, string> = {
  ko: '상시 운영',
  en: 'Open year-round',
  ja: '常時開催',
  zh: '常年开放',
};

const ONGOING_LABEL: Record<Locale, string> = { ko: '진행 중', en: 'Ongoing', ja: '開催中', zh: '进行中' };

const endsLabel = (days: number, locale: Locale): string => {
  if (days === 0) return { ko: '오늘 종료', en: 'Ends today', ja: '本日終了', zh: '今日结束' }[locale];
  return { ko: `종료 D-${days}`, en: `Ends in ${days}d`, ja: `終了まであと${days}日`, zh: `${days}天后结束` }[locale];
};

const startsLabel = (days: number, locale: Locale): string =>
  ({ ko: `D-${days}`, en: `In ${days}d`, ja: `あと${days}日`, zh: `${days}天后开始` }[locale]);

const dayDiff = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Short status chip for a date text: permanent / ongoing / ends soon / starts soon. Null when nothing useful to say. */
export function getEventBadge(date: string | null | undefined, locale: Locale, today: string = todayKst()): EventBadge | null {
  const status = getEventStatus(date, today);
  const range = parseEventRange(date);
  if (status === 'permanent') return { tone: 'permanent', label: PERMANENT_LABEL[locale] || PERMANENT_LABEL.en };
  if (!range) return null;
  if (status === 'ongoing') {
    const left = dayDiff(today, range.end);
    // a one-day event that is today is simply "ongoing"; only multi-day events warn about the end
    if (left <= 3 && range.start !== range.end) return { tone: 'soon', label: endsLabel(left, locale) };
    return { tone: 'ongoing', label: ONGOING_LABEL[locale] || ONGOING_LABEL.en };
  }
  if (status === 'upcoming') {
    const until = dayDiff(today, range.start);
    if (until <= 14) return { tone: 'upcoming', label: startsLabel(until, locale) };
  }
  return null;
}

/** Date text for display: "25.12.01 ~ 25.12.05", or the localized "open year-round" label. */
export function formatEventDate(date: string | null | undefined, locale: Locale): string {
  if (getEventStatus(date) === 'permanent') return PERMANENT_LABEL[locale] || PERMANENT_LABEL.en;
  return String(date).replace(/20(\d{2})/g, '$1').replace(/-/g, '.');
}
