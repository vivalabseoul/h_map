import { describe, expect, it } from 'vitest';
import { generateCourseSchemas, generateLocalBusinessSchema, normalizeInstagramHandle } from '../seo';
import type { Course, Workshop } from '@/types';

const text = (v: string) => ({ ko: v, en: v, ja: v, zh: v });

const studio = (over: Partial<Workshop> = {}): Workshop =>
  ({
    id: '11111111-1111-1111-1111-111111111111',
    slug: 'azit-nurida--c76eaee5',
    ownerId: 'o',
    name: text('Azit Nurida'),
    category: 'pottery',
    description: text('A small pottery studio.'),
    address: text('12 Example-ro, Seoul'),
    lat: 37.5,
    lng: 127.0,
    images: ['https://img.example/1.jpg'],
    rating: 0,
    reviewCount: 0,
    tags: [],
    phone: '',
    region: 'korea',
    status: 'active',
    createdAt: '2026-01-01',
    ...over,
  }) as Workshop;

const course = (over: Partial<Course> = {}): Course =>
  ({
    id: 'c1',
    workshopId: 'w',
    instructorId: 'i',
    title: text('Mug class'),
    description: text('Make a mug.'),
    price: '',
    priceKrw: 50000,
    duration: '2h',
    maxParticipants: 6,
    currentParticipants: 0,
    status: 'open',
    startDate: '',
    endDate: '',
    availableDays: [],
    availableTimes: [],
    createdAt: '',
    ...over,
  }) as Course;

describe('normalizeInstagramHandle', () => {
  it('reads every common way people type it', () => {
    for (const v of [
      'lunant_studio',
      '@lunant_studio',
      '  @lunant_studio  ',
      'instagram.com/lunant_studio',
      'https://www.instagram.com/lunant_studio/',
      'http://instagram.com/lunant_studio?hl=ko',
      'https://m.instagram.com/lunant_studio/#x',
      'https://www.instagram.com/@lunant_studio',
    ]) {
      expect(normalizeInstagramHandle(v)).toBe('lunant_studio');
    }
  });

  it('gives null for empty values, posts, and things that are not a handle', () => {
    for (const v of ['', '   ', null, undefined, '@', 'https://www.instagram.com/', 'https://www.instagram.com/p/AbC123/', 'https://www.instagram.com/reel/xyz', 'has space', 'a'.repeat(31), '한글계정', 'https://example.com/me']) {
      expect(normalizeInstagramHandle(v as string)).toBeNull();
    }
  });
});

describe('generateLocalBusinessSchema', () => {
  it('has no price range, whatever the studio', () => {
    expect(generateLocalBusinessSchema(studio())).not.toHaveProperty('priceRange');
  });

  it('adds sameAs only when there is an Instagram account', () => {
    const withIg = generateLocalBusinessSchema(studio({ snsLinks: { instagram: '@lunant_studio' } }));
    expect(withIg.sameAs).toEqual(['https://www.instagram.com/lunant_studio']);
    for (const instagram of ['', '  ', '@', undefined]) {
      expect(generateLocalBusinessSchema(studio({ snsLinks: { instagram } }))).not.toHaveProperty('sameAs');
    }
    expect(generateLocalBusinessSchema(studio({ snsLinks: undefined }))).not.toHaveProperty('sameAs');
  });

  it('leaves out the rating until there are reviews', () => {
    expect(generateLocalBusinessSchema(studio({ rating: 4.8, reviewCount: 0 }))).not.toHaveProperty('aggregateRating');
    expect(generateLocalBusinessSchema(studio({ rating: 0, reviewCount: 0 }))).not.toHaveProperty('aggregateRating');
    expect(generateLocalBusinessSchema(studio({ rating: 4.5, reviewCount: 3 })).aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.5,
      reviewCount: 3,
    });
  });

  it('never invents values: empty fields are simply missing', () => {
    const bare = generateLocalBusinessSchema(studio({ images: [], address: text(''), description: text(''), phone: '', lat: 0, lng: 0 }));
    for (const key of ['image', 'address', 'description', 'telephone', 'email', 'geo', 'offers']) expect(bare).not.toHaveProperty(key);
    expect(bare.name).toBe('Azit Nurida');
    expect(bare.url).toBe('https://www.artflowmap.com/en/workshops/azit-nurida--c76eaee5');
  });

  it('uses the studio own image only, and KR only for Korean studios', () => {
    const s = generateLocalBusinessSchema(studio());
    expect(s.image).toEqual(['https://img.example/1.jpg']);
    expect((s.address as { addressCountry?: string }).addressCountry).toBe('KR');
    const other = generateLocalBusinessSchema(studio({ region: 'japan' }));
    expect(other.address).not.toHaveProperty('addressCountry');
  });
});

describe('generateCourseSchemas', () => {
  it('is empty for a studio without public classes', () => {
    expect(generateCourseSchemas(studio(), [])).toEqual([]);
    expect(generateCourseSchemas(studio(), [course({ isPrivate: true }), course({ status: 'closed' }), course({ status: 'cancelled' })])).toEqual([]);
  });

  it('makes a Course per public open class and adds offers only with a real price', () => {
    const [priced, free, zero] = generateCourseSchemas(studio(), [
      course(),
      course({ id: 'c2', priceKrw: undefined, price: '약 5만원' }),
      course({ id: 'c3', priceKrw: 0 }),
    ]);
    expect(priced['@type']).toBe('Course');
    expect(priced.offers).toEqual({
      '@type': 'Offer',
      price: 50000,
      priceCurrency: 'KRW',
      url: 'https://www.artflowmap.com/en/workshops/azit-nurida--c76eaee5',
    });
    // a text price such as "about 50,000 won" is never turned into a number
    expect(free).not.toHaveProperty('offers');
    expect(zero).not.toHaveProperty('offers');
  });

  it('skips a class without a title', () => {
    expect(generateCourseSchemas(studio(), [course({ title: text('') })])).toEqual([]);
  });
});
