// ==========================================
// "Request a workshop": a visitor asks for a class at a studio that has no fixed class times yet.
// Pure helpers (no network): validation, the fixed text format stored in inquiries.content, its parser, the title.
//
// Stored in the existing inquiries table (category 'workshop_request'). The content has a fixed shape so that it can be
// parsed (or migrated to real columns) later:
//
//   [WORKSHOP_REQUEST]
//   studio_slug: <slug>
//   preferred_date_1: YYYY-MM-DD
//   preferred_date_2: YYYY-MM-DD        (empty when not given)
//   party_size: <1-20>
//   language: <English|日本語|中文|한국어|Other>
//   message: <free text, may span several lines, always last>
// ==========================================

export const REQUEST_MARKER = '[WORKSHOP_REQUEST]';
export const REQUEST_CATEGORY = 'workshop_request';
export const REQUEST_LANGUAGES = ['English', '日本語', '中文', '한국어', 'Other'] as const;
export type RequestLanguage = (typeof REQUEST_LANGUAGES)[number];

export const PARTY_MIN = 1;
export const PARTY_MAX = 20;
export const MESSAGE_MAX = 1000;
export const EMAIL_MAX = 254;
/** Furthest day ahead a class can be requested (a typo like 2206-01-01 is not a plan) */
export const MAX_DAYS_AHEAD = 365;
/** We promise an answer within 1-2 days, so the earliest day to ask for is today + 2 (Korean date) */
export const MIN_DAYS_AHEAD = 2;

export interface WorkshopRequest {
  studioSlug: string;
  preferredDate1: string;
  preferredDate2: string;
  partySize: number;
  language: RequestLanguage;
  message: string;
}

/** The reasons a request is refused; the form shows a translated text for each (contact_form.err_*). */
export type RequestErrorCode =
  | 'email_invalid'
  | 'name_required'
  | 'date_required'
  | 'date_invalid'
  | 'date_past'
  | 'date_far'
  | 'party_invalid'
  | 'language_invalid'
  | 'message_long'
  | 'studio_missing';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const toUtc = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** A real calendar date written YYYY-MM-DD (2026-02-30 is not one). */
export function isRealDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const ms = toUtc(value);
  const d = new Date(ms);
  const [y, m, day] = value.split('-').map(Number);
  return d.getUTCFullYear() === y && d.getUTCMonth() === m - 1 && d.getUTCDate() === day;
}

export const isEmail = (value: string): boolean => value.length <= EMAIL_MAX && EMAIL_RE.test(value.trim());

/** Today as YYYY-MM-DD in Korea (the studios' time zone), whatever the server's clock zone is. */
export function todayInKorea(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** The earliest date a class can be requested for: today + 2 days, as YYYY-MM-DD. */
export function earliestRequestDate(today: string = todayInKorea()): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + MIN_DAYS_AHEAD)).toISOString().slice(0, 10);
}

function checkDate(value: string, today: string, required: boolean): RequestErrorCode | null {
  if (!value) return required ? 'date_required' : null;
  if (!isRealDate(value)) return 'date_invalid';
  const diffDays = (toUtc(value) - toUtc(today)) / 86_400_000;
  if (diffDays < MIN_DAYS_AHEAD) return 'date_past'; // earlier than today + 2
  if (diffDays > MAX_DAYS_AHEAD) return 'date_far';
  return null;
}

export interface RequestInput {
  name: string;
  email: string;
  studioSlug: string;
  preferredDate1: string;
  preferredDate2?: string;
  partySize: unknown;
  language: string;
  message?: string;
}

export interface ValidationResult {
  ok: boolean;
  /** error code per field, only for the fields that failed */
  errors: Partial<Record<'name' | 'email' | 'studio' | 'date1' | 'date2' | 'party' | 'language' | 'message', RequestErrorCode>>;
}

/** Checks a request the same way in the browser (to show errors early) and on the server (the check that counts). */
export function validateWorkshopRequest(input: RequestInput, today: string = todayInKorea()): ValidationResult {
  const errors: ValidationResult['errors'] = {};

  if (!input.name || !input.name.trim()) errors.name = 'name_required';
  if (!isEmail(input.email || '')) errors.email = 'email_invalid';
  if (!input.studioSlug || !input.studioSlug.trim()) errors.studio = 'studio_missing';

  const d1 = checkDate(input.preferredDate1 || '', today, true);
  if (d1) errors.date1 = d1;
  const d2 = checkDate(input.preferredDate2 || '', today, false);
  if (d2) errors.date2 = d2;

  const party = typeof input.partySize === 'number' ? input.partySize : Number(String(input.partySize ?? '').trim());
  if (!Number.isInteger(party) || party < PARTY_MIN || party > PARTY_MAX) errors.party = 'party_invalid';

  if (!(REQUEST_LANGUAGES as readonly string[]).includes(input.language)) errors.language = 'language_invalid';
  if ((input.message || '').length > MESSAGE_MAX) errors.message = 'message_long';

  return { ok: Object.keys(errors).length === 0, errors };
}

// A value on one "key: value" line must stay on that line
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

/** The fixed text stored in inquiries.content. */
export function buildRequestContent(req: WorkshopRequest): string {
  return [
    REQUEST_MARKER,
    `studio_slug: ${oneLine(req.studioSlug)}`,
    `preferred_date_1: ${oneLine(req.preferredDate1)}`,
    `preferred_date_2: ${oneLine(req.preferredDate2 || '')}`,
    `party_size: ${req.partySize}`,
    `language: ${oneLine(req.language)}`,
    `message: ${(req.message || '').trim()}`,
  ].join('\n');
}

export const isRequestContent = (content: string | null | undefined): boolean =>
  typeof content === 'string' && content.startsWith(REQUEST_MARKER);

const KEYS = ['studio_slug', 'preferred_date_1', 'preferred_date_2', 'party_size', 'language'] as const;

/** Reads the stored text back. Returns null when it is not a request or is malformed. */
export function parseRequestContent(content: string | null | undefined): WorkshopRequest | null {
  if (!isRequestContent(content)) return null;
  const lines = (content as string).split('\n');
  if (lines[0].trim() !== REQUEST_MARKER) return null;

  const found: Record<string, string> = {};
  let index = 1;
  for (const key of KEYS) {
    const line = lines[index];
    const prefix = `${key}:`;
    if (line === undefined || !line.startsWith(prefix)) return null;
    found[key] = line.slice(prefix.length).trim();
    index += 1;
  }
  const messageLine = lines[index];
  if (messageLine === undefined || !messageLine.startsWith('message:')) return null;
  const message = [messageLine.slice('message:'.length), ...lines.slice(index + 1)].join('\n').trim();

  const partySize = Number(found.party_size);
  if (!Number.isInteger(partySize)) return null;
  if (!(REQUEST_LANGUAGES as readonly string[]).includes(found.language)) return null;

  return {
    studioSlug: found.studio_slug,
    preferredDate1: found.preferred_date_1,
    preferredDate2: found.preferred_date_2,
    partySize,
    language: found.language as RequestLanguage,
    message,
  };
}

/** "[클래스 요청] 공방명 · 3명 · 2026-12-20": the title of the inquiry and of the operator's notification. */
export function requestTitle(studioName: string, partySize: number, firstDate: string): string {
  return `[클래스 요청] ${oneLine(studioName)} · ${partySize}명 · ${firstDate}`;
}
