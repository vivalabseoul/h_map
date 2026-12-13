import { describe, expect, it } from 'vitest';
import { parseInquiryWebhook, parseWebhookBody } from '../pushMessage';
import { buildRequestContent, requestTitle } from '../workshopRequest';

const content = buildRequestContent({
  studioSlug: 'azit-nurida--c76eaee5',
  preferredDate1: '2026-12-20',
  preferredDate2: '2026-12-21',
  partySize: 3,
  language: 'English',
  message: 'Hi',
});

const hook = (record: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  type: 'INSERT',
  table: 'inquiries',
  schema: 'public',
  record,
  old_record: null,
  ...extra,
});

describe('parseInquiryWebhook', () => {
  const title = requestTitle('아지트 누리다', 3, '2026-12-20');

  it('turns a new class request into an operator push with the agreed title', () => {
    const push = parseInquiryWebhook(hook({ category: 'workshop_request', title, content }));
    expect(push).toEqual({
      title: '[클래스 요청] 아지트 누리다 · 3명 · 2026-12-20',
      message: '희망 2026-12-20, 2026-12-21 · English',
      link_url: '/admin/inquiries',
    });
  });

  it('still pushes when the content cannot be read (the title is enough)', () => {
    const push = parseInquiryWebhook(hook({ category: 'workshop_request', title, content: 'garbage' }));
    expect(push?.title).toBe(title);
  });

  it('ignores ordinary inquiries and other tables and events', () => {
    expect(parseInquiryWebhook(hook({ category: 'booking', title: 'x', content: 'y' }))).toBeNull();
    expect(parseInquiryWebhook(hook({ category: 'workshop_request', title, content }, { table: 'notifications' }))).toBeNull();
    expect(parseInquiryWebhook(hook({ category: 'workshop_request', title, content }, { type: 'UPDATE' }))).toBeNull();
    expect(parseInquiryWebhook(hook({ category: 'workshop_request', title: '  ', content }))).toBeNull();
    expect(parseInquiryWebhook(null)).toBeNull();
    expect(parseInquiryWebhook('x')).toBeNull();
  });

  it('is not mistaken for a notifications row, and the other way round', () => {
    expect(parseWebhookBody(hook({ category: 'workshop_request', title, content }))).toBeNull();
  });
});
