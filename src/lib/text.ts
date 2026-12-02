// Text that goes into search results (titles, meta descriptions, structured data) has to be plain.
// People paste fancy lettering into studio descriptions (for example mathematical monospace letters): shown as they
// are, they look broken in search results.

// Zero-width characters, control characters, the byte-order mark and the variation selectors that follow emoji
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff\ufe00-\ufe0f]/g;

// Only these blocks are folded to ordinary characters: the "fancy lettering" blocks and full-width Latin letters and digits.
// (Normalising the whole text would also turn Chinese and Japanese punctuation such as the full-width comma into ASCII ones.)
const FANCY =
  /[\u{1D400}-\u{1D7FF}\u{2100}-\u{214F}\u{2460}-\u{24FF}\u{3200}-\u{33FF}\u{FF10}-\u{FF19}\u{FF21}-\u{FF3A}\u{FF41}-\u{FF5A}]/gu;

/**
 * Turns fancy lettering into ordinary letters (monospace "silver" -> "silver", full-width "ABC" -> "ABC", the circled
 * company sign -> "(주)"), drops invisible characters and folds every kind of whitespace and line break into single spaces.
 * Korean, Japanese and Chinese text and their punctuation are left as they are.
 */
export function plainText(text: string | null | undefined): string {
  return (text || '')
    .replace(FANCY, (ch) => ch.normalize('NFKC'))
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
}
