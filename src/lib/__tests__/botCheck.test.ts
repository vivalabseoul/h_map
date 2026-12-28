import { describe, expect, it } from 'vitest';
import { isLikelyBot } from '../botCheck';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

describe('isLikelyBot', () => {
  it.each([CHROME, ANDROID_WEBVIEW, IPHONE])('lets people through: %s', (ua) => {
    expect(isLikelyBot(ua, false)).toBe(false);
    expect(isLikelyBot(ua, undefined)).toBe(false);
  });

  it.each([
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (compatible; Baiduspider/2.0)',
    'python-requests/2.31',
    '',
  ])('leaves out %j', (ua) => {
    expect(isLikelyBot(ua, false)).toBe(true);
  });

  it('leaves out a browser driven by a program', () => {
    expect(isLikelyBot(CHROME, true)).toBe(true);
  });
});
