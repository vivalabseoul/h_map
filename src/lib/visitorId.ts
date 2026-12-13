// The anonymous id a browser keeps in localStorage (afm_visitor_id): a random UUID, never an IP or anything personal.
// A click is sent with it so "how many different visitors" can be counted. An id that does not look right is dropped.

/** The same shape the database accepts (letters, digits and dashes, 8 to 64 characters). */
export const VISITOR_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

/** The id when it has the right shape, otherwise null (the click is then counted without a visitor). */
export function normalizeVisitorId(value: unknown): string | null {
  return typeof value === 'string' && VISITOR_ID_RE.test(value) ? value : null;
}
