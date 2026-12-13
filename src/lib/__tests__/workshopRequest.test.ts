import { describe, expect, it } from 'vitest';
import {
  MESSAGE_MAX,
  REQUEST_MARKER,
  buildRequestContent,
  earliestRequestDate,
  isRealDate,
  isRequestContent,
  parseRequestContent,
  requestTitle,
  todayInKorea,
  validateWorkshopRequest,
  type RequestInput,
  type WorkshopRequest,
} from '../workshopRequest';

const TODAY = '2026-12-13';

const valid: RequestInput = {
  name: 'Anna',
  email: 'anna@example.com',
  studioSlug: 'azit-nurida--c76eaee5',
  preferredDate1: '2026-12-20',
  preferredDate2: '2026-12-21',
  partySize: 3,
  language: 'English',
  message: 'We love ceramics.',
};

describe('validateWorkshopRequest', () => {
  it('accepts a complete request', () => {
    expect(validateWorkshopRequest(valid, TODAY)).toEqual({ ok: true, errors: {} });
  });

  it('accepts a request without a second date and without a message', () => {
    expect(validateWorkshopRequest({ ...valid, preferredDate2: '', message: '' }, TODAY).ok).toBe(true);
    expect(validateWorkshopRequest({ ...valid, preferredDate2: undefined, message: undefined }, TODAY).ok).toBe(true);
  });

  it('refuses a bad email', () => {
    for (const email of ['', 'anna', 'anna@', 'a b@c.com', 'anna@example']) {
      expect(validateWorkshopRequest({ ...valid, email }, TODAY).errors.email).toBe('email_invalid');
    }
  });

  it('needs a name and a studio', () => {
    const r = validateWorkshopRequest({ ...valid, name: '  ', studioSlug: '' }, TODAY);
    expect(r.errors.name).toBe('name_required');
    expect(r.errors.studio).toBe('studio_missing');
  });

  it('wants dates after today, real, and not absurdly far away', () => {
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '' }, TODAY).errors.date1).toBe('date_required');
    expect(validateWorkshopRequest({ ...valid, preferredDate1: TODAY }, TODAY).errors.date1).toBe('date_past');
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '2026-12-01' }, TODAY).errors.date1).toBe('date_past');
    // today + 1 is too soon, today + 2 is the first day that works
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '2026-12-14' }, TODAY).errors.date1).toBe('date_past');
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '2026-12-15' }, TODAY).ok).toBe(true);
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '2026-02-30' }, TODAY).errors.date1).toBe('date_invalid');
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '12/20/2026' }, TODAY).errors.date1).toBe('date_invalid');
    expect(validateWorkshopRequest({ ...valid, preferredDate1: '2099-01-01' }, TODAY).errors.date1).toBe('date_far');
    expect(validateWorkshopRequest({ ...valid, preferredDate2: '2026-12-01' }, TODAY).errors.date2).toBe('date_past');
  });

  it('keeps the party size between 1 and 20 and a whole number', () => {
    for (const partySize of [0, 21, -1, 2.5, 'abc', '', null, undefined]) {
      expect(validateWorkshopRequest({ ...valid, partySize }, TODAY).errors.party).toBe('party_invalid');
    }
    for (const partySize of [1, 20, '4']) {
      expect(validateWorkshopRequest({ ...valid, partySize }, TODAY).errors.party).toBeUndefined();
    }
  });

  it('only knows the listed languages', () => {
    expect(validateWorkshopRequest({ ...valid, language: 'Klingon' }, TODAY).errors.language).toBe('language_invalid');
    for (const language of ['English', '日本語', '中文', '한국어', 'Other']) {
      expect(validateWorkshopRequest({ ...valid, language }, TODAY).errors.language).toBeUndefined();
    }
  });

  it('limits the message length', () => {
    expect(validateWorkshopRequest({ ...valid, message: 'x'.repeat(MESSAGE_MAX + 1) }, TODAY).errors.message).toBe('message_long');
    expect(validateWorkshopRequest({ ...valid, message: 'x'.repeat(MESSAGE_MAX) }, TODAY).ok).toBe(true);
  });
});

describe('dates', () => {
  it('names the earliest day to ask for: today + 2, across month and year ends', () => {
    expect(earliestRequestDate('2026-12-13')).toBe('2026-12-15');
    expect(earliestRequestDate('2026-12-31')).toBe('2027-01-02');
    expect(earliestRequestDate('2027-02-27')).toBe('2027-03-01');
  });

  it('knows real calendar days', () => {
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2027-02-29')).toBe(false);
    expect(isRealDate('2026-13-01')).toBe(false);
    expect(isRealDate('2026-1-1')).toBe(false);
  });

  it('says what day it is in Korea', () => {
    // 2026-12-13 16:00 UTC is already the 14th in Seoul
    expect(todayInKorea(new Date('2026-12-13T16:00:00Z'))).toBe('2026-12-14');
    expect(todayInKorea(new Date('2026-12-13T14:59:00Z'))).toBe('2026-12-13');
  });
});

const request: WorkshopRequest = {
  studioSlug: 'azit-nurida--c76eaee5',
  preferredDate1: '2026-12-20',
  preferredDate2: '2026-12-21',
  partySize: 3,
  language: '日本語',
  message: 'Line one\nLine two: with a colon\n\nLine four',
};

describe('request content format', () => {
  it('starts with the marker and keeps the key order', () => {
    const lines = buildRequestContent(request).split('\n');
    expect(lines[0]).toBe(REQUEST_MARKER);
    expect(lines.slice(1, 6).map((l) => l.split(':')[0])).toEqual([
      'studio_slug',
      'preferred_date_1',
      'preferred_date_2',
      'party_size',
      'language',
    ]);
    expect(lines[6].startsWith('message:')).toBe(true);
  });

  it('is read back exactly, including a multi-line message', () => {
    expect(parseRequestContent(buildRequestContent(request))).toEqual(request);
  });

  it('round-trips an empty second date and an empty message', () => {
    const bare = { ...request, preferredDate2: '', message: '' };
    expect(parseRequestContent(buildRequestContent(bare))).toEqual(bare);
  });

  it('cannot be confused by newlines inside a one-line value', () => {
    const sneaky = { ...request, studioSlug: 'a\nparty_size: 99', language: 'English' as const };
    const parsed = parseRequestContent(buildRequestContent(sneaky));
    expect(parsed?.partySize).toBe(3);
    expect(parsed?.studioSlug).toBe('a party_size: 99');
  });

  it('recognises requests and rejects everything else', () => {
    expect(isRequestContent(buildRequestContent(request))).toBe(true);
    expect(isRequestContent('hello')).toBe(false);
    expect(isRequestContent(null)).toBe(false);
    expect(parseRequestContent('hello')).toBeNull();
    expect(parseRequestContent(`${REQUEST_MARKER}\nstudio_slug: x`)).toBeNull();
    expect(parseRequestContent(buildRequestContent(request).replace('party_size: 3', 'party_size: many'))).toBeNull();
    expect(parseRequestContent(buildRequestContent(request).replace('日本語', 'Klingon'))).toBeNull();
  });
});

describe('requestTitle', () => {
  it('has the agreed shape', () => {
    expect(requestTitle('아지트 누리다', 3, '2026-12-20')).toBe('[클래스 요청] 아지트 누리다 · 3명 · 2026-12-20');
  });

  it('keeps a studio name with a line break on one line', () => {
    expect(requestTitle('A\nB', 1, '2026-12-20')).toBe('[클래스 요청] A B · 1명 · 2026-12-20');
  });
});
