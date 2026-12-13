import { describe, expect, it } from 'vitest';
import { buildReplyBody, buildReplyMailto, studioNameFromTitle } from '../inquiryReply';
import { buildRequestContent, requestTitle, type RequestLanguage } from '../workshopRequest';

const request = (language: RequestLanguage) => ({
  title: requestTitle('Azit Nurida', 3, '2026-12-20'),
  category: 'workshop_request',
  content: buildRequestContent({
    studioSlug: 'azit-nurida--c76eaee5',
    preferredDate1: '2026-12-20',
    preferredDate2: '2026-12-21',
    partySize: 3,
    language,
    message: 'private note that must not be echoed back',
  }),
  userName: 'Anna',
  email: 'anna@example.com',
});

const decode = (mailto: string) => {
  const url = new URL(mailto);
  return { to: decodeURIComponent(url.pathname), subject: url.searchParams.get('subject'), body: url.searchParams.get('body') };
};

describe('buildReplyMailto', () => {
  it('puts the customer address and "Re: title" in the link', () => {
    const { to, subject } = decode(buildReplyMailto(request('English'))!);
    expect(to).toBe('anna@example.com');
    expect(subject).toBe('Re: [클래스 요청] Azit Nurida · 3명 · 2026-12-20');
  });

  it('escapes what would break the link (spaces, &, #, ?, line breaks, non-ASCII)', () => {
    const link = buildReplyMailto({ email: 'a@b.com', title: 'Q&A #1 ? 한글 100%', category: 'other', content: 'x' })!;
    expect(link).not.toMatch(/\s/);
    expect(link.match(/&/g)).toBeNull(); // no body, so the only "&" would be a raw one from the title
    expect(decode(link).subject).toBe('Re: Q&A #1 ? 한글 100%');
  });

  it('answers a class request in the language the customer chose, with the summary', () => {
    const expected: Record<RequestLanguage, string> = {
      English: 'Hello Anna,',
      日本語: 'Anna様',
      中文: 'Anna，您好：',
      한국어: 'Anna님, 안녕하세요.',
      Other: 'Hello Anna,',
    };
    for (const [language, greeting] of Object.entries(expected) as [RequestLanguage, string][]) {
      const body = decode(buildReplyMailto(request(language))!).body!.replace(/\r\n/g, '\n');
      expect(body.startsWith(greeting)).toBe(true);
      expect(body).toContain('Azit Nurida');
      expect(body).toContain('2026-12-20, 2026-12-21');
      expect(body).toMatch(/3/);
    }
  });

  it('does not copy the customer message back, and uses CRLF line breaks', () => {
    const link = buildReplyMailto(request('English'))!;
    expect(decode(link).body).not.toContain('private note');
    expect(link).toContain('%0D%0A');
  });

  it('has no body for other kinds of inquiry', () => {
    const link = buildReplyMailto({ email: 'a@b.com', title: 'Hello', category: 'booking', content: 'text' })!;
    expect(link).not.toContain('body=');
    expect(buildReplyBody({ title: 'Hello', category: 'booking', content: 'text' })).toBe('');
  });

  it('gives null (button disabled) when there is no usable address', () => {
    for (const email of [null, undefined, '', '   ', 'anna', 'anna@', 'a b@c.com', 'a@b']) {
      expect(buildReplyMailto({ ...request('English'), email })).toBeNull();
    }
  });

  it('falls back to the plain subject when a request cannot be read', () => {
    const link = buildReplyMailto({ email: 'a@b.com', title: '[클래스 요청] X · 1명 · 2026-12-20', category: 'workshop_request', content: 'garbled' })!;
    expect(link).not.toContain('body=');
  });
});

describe('studioNameFromTitle', () => {
  it('reads the name back, including a name with a middle dot', () => {
    expect(studioNameFromTitle(requestTitle('Azit Nurida', 3, '2026-12-20'))).toBe('Azit Nurida');
    expect(studioNameFromTitle(requestTitle('A · B', 2, '2026-12-20'))).toBe('A · B');
  });
  it('is null for another kind of title', () => {
    expect(studioNameFromTitle('Hello')).toBeNull();
  });
});
