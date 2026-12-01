import { describe, expect, it } from 'vitest';
import {
  PUSH_BODY_MAX,
  PUSH_CHANNEL_ID,
  PUSH_TITLE_MAX,
  buildFcmMessage,
  isDeadTokenResponse,
  parseWebhookBody,
  safePushPath,
  secretsMatch,
} from '../pushMessage';
import { localizePath } from '../pushPath';

const USER = '11111111-1111-1111-1111-111111111111';

const webhook = (record: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  type: 'INSERT',
  table: 'notifications',
  schema: 'public',
  record,
  old_record: null,
  ...extra,
});

describe('parseWebhookBody', () => {
  it('reads a genuine notifications INSERT webhook', () => {
    const record = parseWebhookBody(webhook({ user_id: USER, title: '새로운 예약 신청', message: '앨리스님이 신청했습니다.', link_url: '/instructor/bookings' }));
    expect(record).toEqual({ user_id: USER, title: '새로운 예약 신청', message: '앨리스님이 신청했습니다.', link_url: '/instructor/bookings' });
  });

  it('tolerates a missing message and link', () => {
    expect(parseWebhookBody(webhook({ user_id: USER, title: 'Hi' }))).toEqual({ user_id: USER, title: 'Hi', message: '', link_url: null });
  });

  it('rejects other tables, other events and malformed bodies', () => {
    expect(parseWebhookBody(webhook({ user_id: USER, title: 'x' }, { table: 'users' }))).toBeNull();
    expect(parseWebhookBody(webhook({ user_id: USER, title: 'x' }, { type: 'DELETE' }))).toBeNull();
    expect(parseWebhookBody(webhook({ user_id: 'not-a-uuid', title: 'x' }))).toBeNull();
    expect(parseWebhookBody(webhook({ user_id: USER, title: '   ' }))).toBeNull();
    expect(parseWebhookBody(webhook({ user_id: USER }))).toBeNull();
    expect(parseWebhookBody(null)).toBeNull();
    expect(parseWebhookBody('text')).toBeNull();
    expect(parseWebhookBody({})).toBeNull();
  });
});

describe('safePushPath', () => {
  it('keeps a path inside the site', () => {
    expect(safePushPath('/my/bookings')).toBe('/my/bookings');
    expect(safePushPath('/ko/instructor/bookings?x=1')).toBe('/ko/instructor/bookings?x=1');
  });

  it('never leads anywhere else', () => {
    expect(safePushPath('https://evil.example')).toBe('/');
    expect(safePushPath('//evil.example')).toBe('/');
    expect(safePushPath('javascript:alert(1)')).toBe('/');
    expect(safePushPath('/\\evil.example')).toBe('/');
    expect(safePushPath('/a\nb')).toBe('/');
    expect(safePushPath('')).toBe('/');
    expect(safePushPath(null)).toBe('/');
    expect(safePushPath(undefined)).toBe('/');
  });
});

describe('localizePath', () => {
  it('adds the language, or keeps one that is already there', () => {
    expect(localizePath('/my/bookings', 'ja')).toBe('/ja/my/bookings');
    expect(localizePath('/en/my/bookings', 'ko')).toBe('/en/my/bookings');
    expect(localizePath('/', 'zh')).toBe('/zh');
    expect(localizePath('https://evil.example', 'ko')).toBe('/ko');
  });
});

describe('buildFcmMessage', () => {
  it('addresses one phone, shows the text and carries the page to open', () => {
    const { message } = buildFcmMessage('token-abc', { user_id: USER, title: '  예약 확정  ', message: '확정되었습니다.', link_url: '/my/bookings' });
    expect(message.token).toBe('token-abc');
    expect(message.notification).toEqual({ title: '예약 확정', body: '확정되었습니다.' });
    expect(message.data).toEqual({ url: '/my/bookings' });
    expect(message.android.notification.channel_id).toBe(PUSH_CHANNEL_ID);
    expect(message.android.priority).toBe('HIGH');
  });

  it('shortens long texts', () => {
    const { message } = buildFcmMessage('t', { user_id: USER, title: 'a'.repeat(500), message: 'b'.repeat(2000) });
    expect(message.notification.title.length).toBe(PUSH_TITLE_MAX);
    expect(message.notification.body.length).toBe(PUSH_BODY_MAX);
    expect(message.notification.title.endsWith('…')).toBe(true);
  });

  it('turns an unsafe link into the home page', () => {
    const { message } = buildFcmMessage('t', { user_id: USER, title: 'x', message: '', link_url: 'https://evil.example' });
    expect(message.data.url).toBe('/');
  });
});

describe('isDeadTokenResponse', () => {
  it('recognises a phone address that no longer exists', () => {
    expect(isDeadTokenResponse(404, null)).toBe(true);
    expect(isDeadTokenResponse(404, { error: { status: 'NOT_FOUND' } })).toBe(true);
    expect(isDeadTokenResponse(400, { error: { status: 'INVALID_ARGUMENT', details: [{ errorCode: 'UNREGISTERED' }] } })).toBe(true);
    expect(isDeadTokenResponse(400, { error: { status: 'INVALID_ARGUMENT', details: [{ errorCode: 'INVALID_ARGUMENT' }] } })).toBe(true);
  });

  it('keeps the address on failures that are not its fault', () => {
    expect(isDeadTokenResponse(500, { error: { status: 'INTERNAL' } })).toBe(false);
    expect(isDeadTokenResponse(429, { error: { status: 'RESOURCE_EXHAUSTED' } })).toBe(false);
    expect(isDeadTokenResponse(401, { error: { status: 'UNAUTHENTICATED' } })).toBe(false);
    expect(isDeadTokenResponse(400, { error: { status: 'INVALID_ARGUMENT', details: [] } })).toBe(false);
    expect(isDeadTokenResponse(503, null)).toBe(false);
  });
});

describe('secretsMatch', () => {
  it('accepts only the exact secret', () => {
    expect(secretsMatch('s3cret-value', 's3cret-value')).toBe(true);
    expect(secretsMatch('s3cret-valuX', 's3cret-value')).toBe(false);
    expect(secretsMatch('short', 's3cret-value')).toBe(false);
  });

  it('never matches when something is missing', () => {
    expect(secretsMatch(null, 's3cret')).toBe(false);
    expect(secretsMatch('s3cret', undefined)).toBe(false);
    expect(secretsMatch('', '')).toBe(false);
    expect(secretsMatch(undefined, undefined)).toBe(false);
  });
});
