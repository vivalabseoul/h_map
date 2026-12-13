// Sends an event to Google Analytics 4 (already installed in the page head). Does nothing when the tag is not there
// (blocked by the visitor, app WebView, tests): measuring must never break a page.
type Gtag = (command: 'event', name: string, params?: Record<string, string | number>) => void;

export function trackEvent(name: string, params?: Record<string, string | number>): void {
  try {
    const gtag = (window as unknown as { gtag?: Gtag }).gtag;
    if (typeof gtag === 'function') gtag('event', name, params);
  } catch {
    // ignore
  }
}
