// ==========================================
// "Reply by email" for the admin inquiries screen. Answers are not sent automatically, so the admin opens their own
// mail app with the customer's address, the subject and (for a class request) a short greeting in the customer's
// language plus a summary of what was asked. Pure functions, covered by tests.
// ==========================================
import { REQUEST_CATEGORY, isEmail, parseRequestContent, type RequestLanguage } from './workshopRequest';

type Lang = 'en' | 'ja' | 'zh' | 'ko';

/** The language a customer wrote in the form ("English", "日本語", ...) -> the template to answer with. "Other" gets English. */
const TEMPLATE_LANG: Record<RequestLanguage, Lang> = {
  English: 'en',
  日本語: 'ja',
  中文: 'zh',
  한국어: 'ko',
  Other: 'en',
};

interface Template {
  greeting: (name: string) => string;
  intro: string;
  studio: string;
  dates: string;
  party: (n: number) => string;
  placeholder: string;
  closing: string;
}

const TEMPLATES: Record<Lang, Template> = {
  en: {
    greeting: (n) => `Hello ${n},`,
    intro: 'Thank you for your workshop request on ArtFlowMap. Here is what we received:',
    studio: 'Studio',
    dates: 'Preferred dates',
    party: (n) => `Number of people: ${n}`,
    placeholder: '(Write your reply here)',
    closing: 'Best regards,\nArtFlowMap',
  },
  ja: {
    greeting: (n) => `${n}様`,
    intro: 'ArtFlowMapへのワークショップのリクエストをありがとうございます。いただいた内容は次のとおりです。',
    studio: '工房',
    dates: '希望日',
    party: (n) => `人数：${n}名`,
    placeholder: '（ここに返信内容を書いてください）',
    closing: '何卒よろしくお願いいたします。\nArtFlowMap',
  },
  zh: {
    greeting: (n) => `${n}，您好：`,
    intro: '感谢您通过 ArtFlowMap 提交体验课程申请。我们收到的内容如下：',
    studio: '工作室',
    dates: '希望日期',
    party: (n) => `人数：${n}人`,
    placeholder: '（请在此填写回复内容）',
    closing: '此致\nArtFlowMap',
  },
  ko: {
    greeting: (n) => `${n}님, 안녕하세요.`,
    intro: '아트플로우맵에 클래스를 요청해 주셔서 감사합니다. 접수된 내용은 아래와 같습니다.',
    studio: '공방',
    dates: '희망 날짜',
    party: (n) => `인원: ${n}명`,
    placeholder: '(여기에 답변을 작성해 주세요)',
    closing: '감사합니다.\n아트플로우맵',
  },
};

/** The studio name out of a request title "[클래스 요청] 공방명 · 3명 · 2026-12-20". Null when the title has another shape. */
export function studioNameFromTitle(title: string): string | null {
  const match = /^\[클래스 요청\]\s*(.+?)\s·\s\d+명\s·\s/.exec(title || '');
  return match ? match[1] : null;
}

export interface ReplyInput {
  email: string | null | undefined;
  title: string;
  category: string;
  content: string;
  userName?: string | null;
}

/** The reply body for a class request (in the customer's language), or '' for every other kind of inquiry. */
export function buildReplyBody(input: Pick<ReplyInput, 'title' | 'category' | 'content' | 'userName'>): string {
  if (input.category !== REQUEST_CATEGORY) return '';
  const request = parseRequestContent(input.content);
  if (!request) return '';
  const tpl = TEMPLATES[TEMPLATE_LANG[request.language]];
  const studio = studioNameFromTitle(input.title) || request.studioSlug;
  const dates = [request.preferredDate1, request.preferredDate2].filter(Boolean).join(', ');
  const name = (input.userName || '').trim() || (TEMPLATE_LANG[request.language] === 'ko' ? '고객' : TEMPLATE_LANG[request.language] === 'en' ? 'there' : '');

  return [
    tpl.greeting(name),
    '',
    tpl.intro,
    `- ${tpl.studio}: ${studio}`,
    `- ${tpl.dates}: ${dates}`,
    `- ${tpl.party(request.partySize)}`,
    '',
    tpl.placeholder,
    '',
    tpl.closing,
  ].join('\n');
}

/** "mailto:" link for the reply, or null when the customer's address is missing or malformed (the button stays disabled). */
export function buildReplyMailto(input: ReplyInput): string | null {
  const email = (input.email || '').trim();
  if (!email || !isEmail(email)) return null;
  const subject = `Re: ${input.title}`;
  const body = buildReplyBody(input).replace(/\n/g, '\r\n');
  const query = [`subject=${encodeURIComponent(subject)}`, ...(body ? [`body=${encodeURIComponent(body)}`] : [])].join('&');
  // the address itself is kept readable; only characters that would end the address are escaped
  return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}?${query}`;
}
