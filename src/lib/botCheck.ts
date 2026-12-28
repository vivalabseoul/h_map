// Robots that announce themselves, and browsers driven by a program, are left out of the visitor and click counts.
// A bot that pretends to be an ordinary browser cannot be told apart here.

const BOT_UA = /bot|crawl|spider|slurp|headless|phantom|puppeteer|playwright|selenium|lighthouse|scrapy|python-requests|curl\/|wget|httpclient|axios|go-http|java\//i;

export function isLikelyBot(userAgent: string | undefined | null, webdriver?: boolean | null): boolean {
  if (webdriver === true) return true;
  if (!userAgent) return true; // a real browser always names itself
  return BOT_UA.test(userAgent);
}

/** The same check for the visitor's own browser. Server side it says "not a bot" (nothing is counted there anyway). */
export function isBotBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return isLikelyBot(navigator.userAgent, navigator.webdriver);
}
