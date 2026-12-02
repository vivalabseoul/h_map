import { describe, expect, it } from 'vitest';
import { makeWorkshopSlug, slugify } from '../slug';

describe('slugify', () => {
  it('turns a name into lower-case letters and digits joined by single dashes', () => {
    expect(slugify('Lunant Studio')).toBe('lunant-studio');
    expect(slugify('  Pottery & Tea -- House! ')).toBe('pottery-tea-house');
    expect(slugify('Café Müller 2')).toBe('cafe-muller-2');
  });

  it('gives an empty text for names without latin letters', () => {
    expect(slugify('루낭트 스튜디오')).toBe('');
    expect(slugify('')).toBe('');
    expect(slugify(null)).toBe('');
    expect(slugify(undefined)).toBe('');
  });

  it('keeps it short and never ends with a dash', () => {
    const slug = slugify('a'.repeat(30) + ' ' + 'b'.repeat(30));
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('makeWorkshopSlug', () => {
  const id = '5a3df5d8-2358-46ff-88fe-250df347dc4f';

  it('joins the English name and the first 8 characters of the id', () => {
    expect(makeWorkshopSlug({ en: 'Lunant Studio', ko: '루낭트 스튜디오' }, id)).toBe('lunant-studio-5a3df5d8');
  });

  it('falls back to "studio" when there is no English name', () => {
    expect(makeWorkshopSlug({ ko: '루낭트 스튜디오' }, id)).toBe('studio-5a3df5d8');
    expect(makeWorkshopSlug({}, id)).toBe('studio-5a3df5d8');
  });

  it('makes different slugs for studios with the same name', () => {
    const other = '9b1c0000-0000-4000-8000-000000000000';
    expect(makeWorkshopSlug({ en: 'Clay' }, id)).not.toBe(makeWorkshopSlug({ en: 'Clay' }, other));
  });
});
